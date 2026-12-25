// Der Ton zu Dosenrausch: alles frisch gerechnet, keine einzige Aufnahme. Ohne AudioContext bleibt es eben still.

let audio = null, sounds = null, band = null, rush = null, playing = 0, next = 0, beat = 0, hurry = false, woken = 0;

/** Erst nach einem Klick, vorher lässt der Browser nichts hören. context: zum Prüfen ein anderer als der Lautsprecher */
export function open(context) {
  if (audio) return pause(false);
  try {
    audio = context || new AudioContext();
    woken = context ? Infinity : performance.now();
  } catch {
    return;
  }
  const press = audio.createDynamicsCompressor();
  press.threshold.value = -20;
  press.ratio.value = 14;
  press.connect(audio.destination);
  [sounds, band] = [.85, .27].map(level => {
    const gain = audio.createGain();
    gain.gain.value = level;
    gain.connect(press);
    return gain;
  });
  rush = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  const data = rush.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}
export function close() {
  music(false);
  audio?.close?.().catch(() => {});
  audio = sounds = band = rush = null;
  next = 0;   // die nächste Uhr fängt wieder bei null an
}
export const pause = still => { woken = still ? -Infinity : performance.now(); (still ? audio?.suspend?.() : audio?.resume?.())?.catch(() => {}); };   // wird sie dabei geschlossen, ist es eh egal

let muted = false, chips = false;
/** Alles auf Rechteck: So klang es, als Spiele noch aus Pixeln waren */
export const chip = on => { chips = on; };
export const mute = still => { muted = still; };
/** Solange die Tonausgabe schläft, etwa in einem anderen Tab, steht ihre Uhr. Alles bis dahin Bestellte ginge beim Aufwachen auf
 * einen Schlag los. Gleich nach dem Wecken braucht sie nur einen Augenblick. */
const silent = into => !audio || muted && into === sounds || audio.state !== "running" && performance.now() - woken > 1000;

/** Ein Ton. to: Dorthin rutscht er, wait: erst in so vielen Sekunden */
function note(from, { to = from, wait = 0, long = .2, wave = "sine", loud = .3, attack = .004, into = sounds, at = null } = {}) {
  if (silent(into)) return null;
  const start = at ?? audio.currentTime + wait, voice = audio.createOscillator(), volume = audio.createGain();
  voice.type = chips ? "square" : wave;
  if (chips && wave !== "square") loud *= .4;   // Rechteck klingt viel lauter
  voice.frequency.setValueAtTime(from, start);
  if (to !== from) voice.frequency.exponentialRampToValueAtTime(to, start + long);
  volume.gain.setValueAtTime(.0001, start);
  volume.gain.exponentialRampToValueAtTime(loud, start + attack);
  volume.gain.exponentialRampToValueAtTime(.0001, start + long);
  voice.connect(volume).connect(into);
  voice.start(start);
  voice.stop(start + long + .02);
  return voice;
}

/** Rauschen durch ein Filter, das von from nach to wandert */
function hiss(from, to, { wait = 0, long = .15, loud = .3, kind = "bandpass", sharp = 1, into = sounds, at = null } = {}) {
  if (silent(into)) return;
  const start = at ?? audio.currentTime + wait, source = audio.createBufferSource(), filter = audio.createBiquadFilter(), volume = audio.createGain();
  source.buffer = rush;
  filter.type = kind;
  filter.Q.value = sharp;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + long);
  volume.gain.setValueAtTime(loud, start);
  volume.gain.exponentialRampToValueAtTime(.0001, start + long);
  source.connect(filter).connect(volume).connect(into);
  source.start(start, Math.random() * .5, long + .02);
}

const SCALE = [0, 2, 4, 7, 9], pitch = step => 392 * 2 ** ((SCALE[step % 5] + 12 * Math.floor(step / 5)) / 12);
/** Ein Schlag auf leere Dosen: ein kurzer Ton mit hellem Oberton */
function clang(frequency, wait = 0, loud = .3) {
  note(frequency, { wait, long: .32, loud });
  note(frequency * 2.76, { wait, long: .09, loud: loud * .5 });
  note(frequency * 5.4, { wait, long: .04, loud: loud * .25 });
}

export const pick = () => clang(880, 0, .12);
export const swap = () => { hiss(400, 1800, { long: .13, loud: .22 }); note(260, { to: 420, long: .12, wave: "triangle", loud: .16 }); };
export const refuse = () => { note(190, { to: 150, long: .1, wave: "square", loud: .1 }); note(150, { to: 105, wait: .11, long: .16, wave: "square", loud: .1 }); };
export const rattle = () => { for (let i = 0; i < 5; i++) { hiss(3200 + Math.random() * 2500, 2600, { wait: i * .035, long: .03, loud: .25, sharp: 6 }); note(1900 + Math.random() * 900, { wait: i * .035, long: .05, loud: .05 }); } };
/** Kauen. Mit jeder Runde einer Kette eine Stufe höher */
export function crunch(chain, many) {
  const step = Math.min(chain - 1, 9);
  for (let i = 0; i < Math.min(5, many - 1); i++) clang(pitch(step + i), i * .045, .26);
  for (let i = 0; i < 3; i++) hiss(1500 + Math.random() * 1800, 500, { wait: i * .05, long: .05, loud: .34, sharp: 2 });
}
export const land = () => clang(300 + Math.random() * 90, 0, .06);
export const born = () => { for (let i = 0; i < 6; i++) clang(pitch(5 + i), i * .04, .13); };
export const beam = () => { note(1500, { to: 180, long: .4, wave: "sawtooth", loud: .11 }); hiss(5200, 500, { long: .42, loud: .3 }); clang(pitch(9), 0, .18); };
export const boom = (big = 1) => { note(130, { to: 32, long: .5 * big, loud: .75 }); hiss(1500, 70, { long: .55 * big, loud: .6, kind: "lowpass" }); hiss(5000, 900, { long: .09, loud: .3, kind: "highpass" }); };
export const zap = wait => { note(700 + Math.random() * 500, { to: 2600, wait, long: .07, wave: "square", loud: .07 }); hiss(4200, 7600, { wait, long: .05, loud: .14, sharp: 4 }); };
/** Eine Silbe Gebrabbel, jeder in seiner Tonlage */
export const voice = pitch => { const from = pitch * (.85 + Math.random() * .4); note(from, { to: from * (.8 + Math.random() * .5), long: .07, wave: "triangle", loud: .16 }); };
export const key = () => { hiss(2300 + Math.random() * 1400, 1500, { long: .022, loud: .32, sharp: 3 }); };
export const magic = () => { for (let i = 0; i < 12; i++) note(pitch(3 + i), { wait: i * .028, long: .3, wave: "triangle", loud: .1 }); hiss(900, 9000, { long: .5, loud: .12, sharp: 3 }); };
export const letter = isNew => { clang(1319, 0, .16); clang(isNew ? 1976 : 1047, .1, .16); if (isNew) clang(2637, .2, .14); };
export const forward = () => { hiss(300, 3000, { long: .25, loud: .2 }); [233, 220, 165].forEach((one, i) => note(one, { wait: .08 + i * .1, long: .16, wave: "square", loud: .08 })); };
export const shuffle = () => { for (let i = 0; i < 9; i++) { hiss(1200 + i * 300, 2500, { wait: i * .05, long: .05, loud: .2 }); clang(300 + Math.random() * 700, i * .05, .06); } };
export const cash = () => { hiss(5000, 9000, { long: .05, loud: .2 }); clang(1568, .06, .22); clang(2093, .15, .26); };
export const tick = () => clang(1568, 0, .1);
export const alarm = () => { note(988, { long: .09, wave: "square", loud: .06 }); note(988, { wait: .13, long: .09, wave: "square", loud: .06 }); };
export const star = i => { for (const step of [0, 2, 4]) clang(pitch(i * 2 + step + 2), step * .03, .24); hiss(6000, 11000, { long: .4, loud: .07, kind: "highpass" }); };
export const cheer = step => { for (const up of [0, 4, 7, 12]) note(261.6 * 2 ** ((up + step * 2) / 12), { long: .5, wave: "sawtooth", loud: .05, attack: .05 }); };
export function burp(long = .5, wait = 0) {
  if (silent(sounds)) return;
  const start = audio.currentTime + wait, voice = audio.createOscillator(), wobble = audio.createOscillator(), depth = audio.createGain(), throat = audio.createBiquadFilter(), volume = audio.createGain();
  voice.type = "sawtooth";
  voice.frequency.setValueAtTime(105 + Math.random() * 25, start);
  voice.frequency.exponentialRampToValueAtTime(46, start + long);
  wobble.frequency.value = 26;
  depth.gain.value = 24;
  throat.type = "lowpass";
  throat.frequency.setValueAtTime(1000, start);
  throat.frequency.exponentialRampToValueAtTime(250, start + long);
  volume.gain.setValueAtTime(.0001, start);
  volume.gain.exponentialRampToValueAtTime(.5, start + .05);
  volume.gain.exponentialRampToValueAtTime(.0001, start + long);
  wobble.connect(depth).connect(voice.frequency);
  voice.connect(throat).connect(volume).connect(sounds);
  for (const one of [voice, wobble]) { one.start(start); one.stop(start + long + .02); }
}
/** Magenknurren: ein tiefer Ton, der ein paarmal umkippt */
export const rumble = () => { let wait = 0; for (let i = 0; i < 5; i++) { const long = .16 + Math.random() * .3; note(58 + Math.random() * 34, { to: 42 + Math.random() * 60, wait, long, wave: "sawtooth", loud: .13, attack: .03 }); hiss(300, 140 + Math.random() * 260, { wait, long, loud: .3, kind: "lowpass", sharp: 4 }); wait += long * .8; } };
/** Ein Knurren aus dem Umschlag */
export const growl = () => { burp(.7); note(70, { to: 48, long: .6, wave: "sawtooth", loud: .16 }); hiss(260, 120, { long: .6, loud: .4, kind: "lowpass" }); };
/** Tusch mit Blech */
export const win = () => [[523, 0], [523, .13], [523, .26], [698, .39], [880, .56], [784, .73], [1047, .9]].forEach(([one, wait], i, all) => {
  for (const [times, loud] of [[1, .11], [1.5, .06], [.5, .09]]) note(one * times, { wait, long: i === all.length - 1 ? 1.1 : .2, wave: "sawtooth", loud, attack: .02 });
});
/** Die Posaune, der gerade die Luft ausgeht */
export const lose = () => [[311, .28], [294, .28], [277, .28], [262, 1]].forEach(([one, long], i) => {
  note(one, { to: i === 3 ? one * .8 : one * .97, wait: i * .32, long, wave: "sawtooth", loud: .13, attack: .03 });
  note(one / 2, { to: i === 3 ? one * .4 : one * .485, wait: i * .32, long, wave: "square", loud: .05, attack: .03 });
});

// --- Die Kapelle ---

/* Je Stück: steps Achtel im Takt, long Sekunden je Achtel. bass: 1 Grundton, 5 die Quinte darunter, 8 die Oktave. chop: Akkordschlag,
 * kick und hat: Schlagzeug. bass darf auch über zwei Takte gehen. tune: eine Achtel je Eintrag, _ schweigt, - hält den Ton davor. */
const SONGS = {
  // Speiseröhre: die Dosenpolka
  polka: { steps: 4, long: .235, waves: ["square"], chords: "C C G G G G C C F F C C G G C C", bass: "1.1.1.5.", chop: ".x.x", kick: "x...", hat: ".x.x",
    tune: "e5 g5 e5 c5 e5 _ g5 _ d5 f5 d5 b4 d5 _ g4 _ d5 e5 f5 d5 b4 _ d5 _ e5 d5 c5 e5 g5 _ _ _ a5 c6 a5 f5 a5 _ f5 _ g5 a5 g5 e5 c5 _ e5 _ d5 g5 f5 d5 b4 d5 g4 b4 c5 e5 g5 e5 c5 _ c5 _" },
  // Magen: der Magensaft-Walzer, auf dem Leierkasten
  waltz: { steps: 6, long: .172, waves: ["square", "triangle"], chords: "F F C7 C7 C7 C7 F F F F7 Bb Bb Gm C7 F F", bass: "1.....", chop: "..x.x.", kick: "x.....", hat: "..x.x.",
    tune: "c5 _ f5 _ a5 _ a5 - - - f5 _ g5 _ e5 _ c5 _ bb5 - - - g5 _ c5 _ e5 _ g5 _ bb5 _ a5 _ g5 _ a5 _ c6 _ a5 _ f5 - - - _ _ " +
      "c5 _ f5 _ a5 _ c6 - - - a5 _ bb5 _ f5 _ d5 _ d6 - - - bb5 _ d6 _ bb5 _ g5 _ c6 _ g5 _ e5 _ f5 _ a5 g5 f5 e5 f5 - - - _ _" },
  // Darm: der Blinddarm-Cha-Cha
  cha: { steps: 8, long: .198, waves: ["sine", "bell"], chords: "Am Am Dm Am E7 E7 Am Am Dm G C F Dm E7 Am Am", bass: "1..58.5.", chop: "..x...xx", kick: "x..x....", hat: "x.xxx.xx",
    tune: "a4 _ c5 _ e5 _ d5 c5 e5 - - _ _ _ _ _ d5 _ f5 _ a5 _ g5 f5 e5 - - _ _ _ _ _ g#4 _ b4 _ d5 _ c5 b4 d5 - - _ e5 d5 b4 g#4 a4 _ _ c5 _ _ e5 _ a5 - - _ _ _ _ _ " +
      "a5 _ f5 _ d5 _ f5 a5 g5 - - _ b4 _ d5 _ g5 _ e5 _ c5 _ e5 g5 f5 - - _ a4 _ c5 _ f5 _ e5 d5 _ _ a4 _ e5 _ d5 _ b4 _ g#4 _ a4 _ c5 e5 _ a5 _ _ _ e5 _ a4 - _ _ _" },
  // Endgegner: der Haltbarkeits-Tango
  tango: { steps: 8, long: .186, waves: ["sawtooth"], chords: "Dm Dm Gm Dm A7 A7 Dm Dm Gm Dm A7 Dm Bb Gm A7 Dm", bass: "1.1.1.15", chop: "x.x.x.xx", kick: "x.x.x.x.", hat: "......xx",
    tune: "d5 _ d5 f5 e5 d5 c#5 _ d5 - _ a4 _ a4 _ _ g5 _ g5 bb5 a5 g5 f5 _ a5 - _ f5 _ d5 _ _ c#5 _ e5 _ g5 _ e5 _ bb5 _ a5 g5 _ e5 _ c#5 d5 _ f5 _ a5 _ f5 _ d6 - - _ _ a5 _ _ " +
      "bb5 _ g5 _ d5 _ g5 bb5 a5 _ f5 _ d5 _ f5 a5 g5 _ e5 _ c#5 _ e5 g5 f5 - _ e5 d5 _ _ _ d6 _ bb5 _ f5 _ bb5 d6 bb5 _ g5 _ d5 _ _ _ a5 g5 f5 e5 d5 c#5 b4 c#5 d5 _ d5 _ d5 - _ _" },
  // Der Wikingerchor, in Quinten, und jeder ein bisschen zu tief
  vikings: { steps: 4, long: .2, waves: ["choir"], chords: "G G C G Am D G D G G C G Am D G G", bass: "1.5.", chop: "....", kick: "x.xx", hat: "....",
    tune: "d5 - b4 - d5 - b4 - e5 - c5 - d5 - b4 - c5 c5 c5 a4 d5 - a4 - b4 - - _ a4 - - _ d5 - b4 - g5 - d5 - e5 - g5 - d5 - b4 - c5 c5 e5 c5 d5 c5 a4 f#4 g4 - - _ g4 _ d5 _" },
};
const STEPS = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }, hertz = key => 440 * 2 ** ((key - 69) / 12);
const keyOf = name => STEPS[name[0].toLowerCase()] + (name[1] === "#") - (name[1] === "b");
for (const song of Object.values(SONGS)) {
  song.tune = song.tune.split(" ").map((one, i, all) => {   // -> [Ton, wie viele Achtel] oder nichts
    let held = 1;
    while (all[i + held] === "-") held++;
    return one.length > 1 ? [hertz(12 + keyOf(one) + 12 * one.at(-1)), held + (all[(i + held) % all.length] === "_" ? .7 : -.1)] : one === "_" ? [0, .9] : null;
  });
  song.chords = song.chords.split(" ").map(name => {
    const root = keyOf(name), minor = /m/.test(name);
    const tones = [0, minor ? 3 : 4, 7, ...name.endsWith("7") ? [10] : []].map(up => hertz(root + up + (root + up > 9 ? 60 : 72)));   // eng beieinander, zwischen b4 und a5
    return { bass: { 1: hertz(root + (root > 5 ? 36 : 48)), 5: hertz(root + 43), 8: hertz(root + (root > 5 ? 48 : 60)) }, tones: tones.sort((a, b) => a - b) };
  });
}
let song = SONGS.polka;

/** Eine Achtel. In jedem dritten Durchgang spielt die Melodie, was ihr zu den Akkorden gerade einfällt. */
function eighth(at, long) {
  const { steps, chords, tune, waves } = song, part = beat % steps, chord = chords[Math.floor(beat / steps) % chords.length], into = band;
  const place = beat % tune.length, free = Math.floor(beat / tune.length) % 3 === 2, deep = song.bass[beat % song.bass.length];
  if (deep !== ".") note(chord.bass[deep], { at, long: long * 1.5, wave: "triangle", loud: .8, attack: .01, into });
  if (song.chop[part] === "x") for (const one of [chord.tones[0], chord.tones.at(-2)]) note(one / 2 * 1.004, { at, long: long * .55, wave: "square", loud: .1, into });
  const some = () => chord.tones[Math.floor(Math.random() * chord.tones.length)] * (Math.random() < .3 ? 2 : 1), [written, held] = tune[place] || [], tone = free ? held && Math.random() < .75 && some() : written;
  if (tone) {
    const length = long * held;
    if (free) for (const off of [.996, 1.004]) note(tone * off, { at, long: length, wave: "triangle", loud: .35, attack: .01, into });
    else for (const wave of waves) {
      if (wave === "bell") note(tone * 4, { at, long: .12, loud: .12, into });   // der Schlegel aufs Holz
      else if (wave === "choir") for (const [off, loud] of [[.5, .13], [.497, .1], [.75, .08], [.25, .12]]) note(tone * off, { at, long: length, wave: "sawtooth", loud, attack: .03, into });
      else for (const off of [.996, 1.004]) note(tone * off, { at, long: length, wave, loud: LOUD[wave], attack: .01, into });
    }
  }
  if (song.hat[part] === "x" || hurry) hiss(7000, 9000, { at, long: .03, loud: .18, kind: "highpass", into });
  if (song.kick[part] === "x") hiss(300, 60, { at, long: .09, loud: .7, kind: "lowpass", into });
  beat++;
}
const LOUD = { square: .13, triangle: .2, sine: .34, sawtooth: .12 };
/** Alles, was in der nächsten halben Sekunde klingt, wird vorab bestellt: So stolpert die Musik nicht, wenn es im Bild kracht. */
export function perform(until) {
  while (next < until) {
    const long = song.long * (hurry ? .81 : 1);
    eighth(next, long);
    next += long;
  }
}
export function music(on, name) {
  clearInterval(playing);
  if (name && song !== SONGS[name]) [song, beat] = [SONGS[name], 0];
  playing = 0;
  if (!on || !audio) return;
  next = Math.max(next, audio.currentTime + .1);
  playing = setInterval(() => { if (audio?.state === "running") { next = Math.max(next, audio.currentTime + .02); perform(audio.currentTime + .5); } }, 120);
}
/** Nur noch wenige Züge: Die Kapelle wird nervös */
export const rushed = on => { hurry = on; };
