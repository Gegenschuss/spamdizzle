// Der Ton zu Dosenrausch: alles frisch gerechnet, keine einzige Aufnahme. Ohne AudioContext bleibt es eben still.

let audio = null, desk = null, sounds = null, band = null, rush = null, playing = 0, next = 0, beat = 0, hurry = false, woken = 0;

/** Erst nach einem Klick, vorher lässt der Browser nichts hören. context: zum Prüfen ein anderer als der Lautsprecher */
export function open(context) {
  if (audio) return pause(false);
  try {
    audio = context || new AudioContext();
    woken = context ? Infinity : performance.now();
  } catch {
    return;
  }
  desk = audio.createDynamicsCompressor();
  desk.threshold.value = -12;
  desk.knee.value = 6;   // sonst fängt er zu früh an und hört zu früh auf: Zwei Rumse auf einmal wären übersteuert
  desk.ratio.value = 14;
  desk.connect(audio.destination);
  sounds = audio.createGain();
  sounds.gain.value = .85;
  sounds.connect(desk);
  seat();
  rush = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  const data = rush.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  if (context) return;
  audio.resume?.()?.catch(() => {});   // manche Browser fangen im Schlaf an
  if (wished) music(true);   // bestellt war sie schon, bevor jemand geklickt hat
}
export function close() {
  music(false);
  audio?.close?.().catch(() => {});
  audio = desk = sounds = band = rush = null;
  next = busy = 0;   // die nächste Uhr fängt wieder bei null an
}
export const pause = still => { woken = still ? -Infinity : performance.now(); (still ? audio?.suspend?.() : audio?.resume?.())?.catch(() => {}); };   // wird sie dabei geschlossen, ist es eh egal

let muted = false, chips = false, wished = false, busy = 0;   // busy: bis dahin läuft noch eine Fanfare
/** Alles auf Rechteck: So klang es, als Spiele noch aus Pixeln waren */
export const chip = on => { chips = on; };
export function mute(still) {
  muted = still;
  if (!audio) return;
  if (still) { fade(tray); tray = null; busy = 0; }
  sounds.gain.setTargetAtTime(still ? 0 : .85, audio.currentTime, .02);   // auch was schon bestellt war, ist sofort still
}
/** Solange die Tonausgabe schläft, etwa in einem anderen Tab, steht ihre Uhr. Alles bis dahin Bestellte ginge beim Aufwachen auf
 * einen Schlag los. Gleich nach dem Wecken braucht sie nur einen Augenblick. */
const silent = into => !audio || muted && into === sounds || audio.state !== "running" && performance.now() - woken > 1000;

/** Ein Ton. to: Dorthin rutscht er, wait: erst in so vielen Sekunden, hold: Dieser Anteil klingt voll, shake: So weit zittert er */
function note(from, { to = from, wait = 0, long = .2, wave = "sine", loud = .3, attack = .004, hold = 0, shake = 0, into = sounds, at = null } = {}) {
  if (silent(into)) return null;
  const start = at ?? audio.currentTime + wait, voice = audio.createOscillator(), volume = audio.createGain();
  voice.type = chips ? "square" : wave;
  if (chips && wave !== "square") loud *= .4;   // Rechteck klingt viel lauter
  voice.frequency.setValueAtTime(from, start);
  if (to !== from) voice.frequency.exponentialRampToValueAtTime(to, start + long);
  else if (shake) for (let i = 1; i * .09 < long; i++) voice.frequency.linearRampToValueAtTime(from * (1 + (i % 2 ? shake : -shake)), start + i * .09);
  volume.gain.setValueAtTime(.0001, start);
  volume.gain.exponentialRampToValueAtTime(loud, start + attack);
  if (hold) volume.gain.setValueAtTime(loud, start + Math.max(attack, long * hold));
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

const SCALE = [0, 2, 4, 7, 9], pitch = step => { step = Math.max(0, Math.round(step) || 0); return 392 * 2 ** ((SCALE[step % 5] + 12 * Math.floor(step / 5)) / 12); };
/** Ein Schlag auf leere Dosen: ein kurzer Ton mit hellem Oberton */
function clang(frequency, wait = 0, loud = .3) {
  note(frequency, { wait, long: .32, loud });
  note(frequency * 2.76, { wait, long: .09, loud: loud * .5 });
  if (frequency < 3000) note(frequency * 5.4, { wait, long: .04, loud: loud * .25 });   // darüber hört es nicht einmal mehr der Hund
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
export const key = () => { hiss(2300 + Math.random() * 1400, 1500, { long: .03, loud: .5, sharp: 3 }); };
export const stamp = () => { note(130, { to: 55, long: .13, wave: "square", loud: .16 }); hiss(300, 1200, { long: .07, loud: .12 }); };
export const magic = () => { for (let i = 0; i < 12; i++) note(pitch(3 + i), { wait: i * .028, long: .3, wave: "triangle", loud: .1 }); hiss(900, 9000, { long: .5, loud: .12, sharp: 3 }); };
export const letter = isNew => { clang(1319, 0, .16); clang(isNew ? 1976 : 1047, .1, .16); if (isNew) clang(2637, .2, .14); };
export const forward = () => { hiss(300, 3000, { long: .25, loud: .2 }); [233, 220, 165].forEach((one, i) => note(one, { wait: .08 + i * .1, long: .16, wave: "square", loud: .08 })); };
export const shuffle = () => { for (let i = 0; i < 9; i++) { hiss(1200 + i * 300, 2500, { wait: i * .05, long: .05, loud: .2 }); clang(300 + Math.random() * 700, i * .05, .06); } };
export const cash = () => { hiss(5000, 9000, { long: .05, loud: .2 }); clang(1568, .06, .22); clang(2093, .15, .26); };
export const tick = () => clang(1568, 0, .1);
export const alarm = () => { note(988, { long: .09, wave: "square", loud: .06 }); note(988, { wait: .13, long: .09, wave: "square", loud: .06 }); };
export const star = i => { for (const step of [0, 2, 4]) clang(pitch(i * 2 + step + 2), step * .03, .24); hiss(6000, 11000, { long: .4, loud: .07, kind: "highpass" }); };
export const cheer = step => { for (const up of [0, 4, 7, 12]) note(261.6 * 2 ** ((up + step * 2) / 12), { long: .5, wave: "sawtooth", loud: .05, attack: .05 }); };
// Klopskanone: ping, hot, spat, plop, thud, drum und feast
/** Jeder Treffer eine Stufe höher */
export const ping = n => { const step = Math.min(n - 1, 17); clang(pitch(step), 0, .2); if (n > 17) clang(pitch(17) * 1.5, .03, .12); };
export const hot = n => { ping(n); note(pitch(Math.min(n - 1, 17)) / 2, { long: .16, wave: "triangle", loud: .22 }); };
export const spat = () => { note(150, { to: 70, long: .16, wave: "sawtooth", loud: .3 }); hiss(900, 260, { long: .16, loud: .5 }); note(420, { to: 900, long: .09, wave: "triangle", loud: .18 }); };
export const plop = (i, many) => { note(pitch(3 + i % 12), { to: pitch(3 + i % 12) * 1.5, long: .07, wave: "triangle", loud: many > 14 ? .13 : .2 }); };
export const thud = () => note(140, { to: 90, long: .07, loud: .18 });
export const drum = () => { for (let i = 0; i < 26; i++) hiss(260 + i * 14, 180, { wait: i * .045, long: .05, loud: .12 + i * .012, kind: "lowpass" }); };
/** Das Sülzfieber: eine Fanfare, die nicht mehr aufhört aufzusteigen */
export const feast = () => {
  const tune = [[523, .15], [523, .15], [523, .15], [659, .3], [784, .3], [698, .15], [659, .15], [698, .3], [880, .45], [784, .15], [880, .15], [988, .15], [1047, .9]];
  let wait = 0;
  for (const [one, long] of tune) {
    for (const [up, loud] of [[1, .1], [1.005, .1], [.5, .09], [.75, .05]]) note(one * up, { wait, long: long + .12, wave: "sawtooth", loud, attack: .012 });
    hiss(6500, 9000, { wait, long: .05, loud: .14, kind: "highpass" });
    note(130, { to: 60, wait, long: .1, loud: .5 });
    wait += long;
  }
  for (let i = 0; i < 24; i++) clang(pitch(5 + i % 15), wait - .7 + i * .06, .08);
  if (!silent(sounds)) busy = audio.currentTime + wait;
  return !silent(sounds);
};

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

// --- Die Kapelle ---

/* Je Stück: steps Schritte im Takt, long Sekunden je Schritt. bass: 1 Grundton, 5 die Quinte darunter, 8 die Oktave. chop: Akkordschlag,
 * kick, snap und hat: Schlagzeug, x ein Schlag, r ein Wirbel, o ein Becken, das nachklingt. fill: snap im letzten Takt eines Abschnitts.
 * Muster dürfen über zwei Takte gehen. chords: einer je Takt, C/G teilt ihn. tune: ein Schritt je Eintrag, _ schweigt, - hält den Ton davor,
 * c5/d5 teilt den Schritt, c5>g4 rutscht hinunter. alt: ebenso die zweite Stimme. waves, alto, comp und low: Klangfarben für tune, alt, chop und bass.
 * form: in welcher Folge die Abschnitte a, b, c drankommen, was in ihnen steht, geht vor. turns: Jede zweite Runde tauschen die Stimmen das Instrument.
 * build: was sich mit stage() ändert, bei Stücken mit fast mit mood(). fast: so viel schneller, climb: so viele Halbtöne höher wird es dabei höchstens.
 * mad: dreht dabei durch. loud: im Vergleich zur Polka. soft: Was höher liegt, klingt gedämpft.
 * In fast allen steckt Dieters Motiv, die Stufen 3 1 5 6 4 2 1: „Ich bin Die-ter, ich bin leer.“ */
const SONGS = {
  // Speiseröhre: die Dosenpolka
  polka: { steps: 4, long: .235, waves: ["square"], chords: "C G7/C G G G G C C F F C C G G C C", bass: "1.1.1.5.", chop: ".x.x", kick: "x...", hat: ".x.x",
    tune: "e5 c5 g5 a5 f5 d5 c5 _ d5 f5 d5 b4 d5 _ g4 _ d5 e5 f5 d5 b4 _ d5 _ e5 d5 c5 e5 g5 _ _ _ a5 c6 a5 f5 a5 _ f5 _ g5 a5 g5 e5 c5 _ e5 _ d5 g5 f5 d5 b4 d5 g4 b4 c5 e5 g5 e5 c5 _ c5 _" },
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
    tune: "b4 - g4 - d5 - - _ e5 - c5 - d5 - b4 - c5 c5 a4 _ a4 - d5 - g4 - - _ a4 - d5 _ b4 - g4 - d5 - g5 - e5 - g5 - d5 - b4 - c5 c5 e5 c5 d5 c5 a4 f#4 g4 - - _ g4 _ d5 _" },
  // Bucht mit Briefkasten: das Klops-Shanty, auf der Quetschkommode
  shanty: { steps: 6, long: .168, loud: .95, soft: 3600, waves: ["reed"], alto: ["reed"], bass: "1..5..", chop: "..x..x", kick: "x.....", snap: "...x..", fill: "x..xrr", form: "abac",
    a: { chords: "G/C G C/G D G/C G/Em C/D7 G", tune: "b4 g4 d5 e5 c5 a4 | g4 - - _ _ b4 | c5 - e5 d5 - b4 | a4 - - _ _ a4 | b4 g4 d5 e5 c5 a4 | g4 - b4 e5 - d5 | c5 - b4 a4 - f#4 | g4 - - _ _ _",
      alt: "_ _ _ _ _ _ | _ _ _ d5 d5 _ | _ _ _ _ _ _ | _ _ _ d5 d5 _ | _ _ _ _ _ _ | _ _ _ g4 - b4 | e4 - g4 f#4 - d4 | b3 - _ d5 d5 _" },
    b: { chords: "C G F C C G Am/D7 G", tune: "e5 - e5 e5 - d5 | d5 - b4 g4 - b4 | c5 - c5 c5 - a4 | g4 - - _ _ g4 | c5 - e5 g5 - e5 | d5 - g5 d5 - b4 | c5 - a4 f#4 - a4 | g4 - - _ _ _",
      alt: "c5 - c5 c5 - b4 | b4 - g4 d4 - g4 | a4 - a4 a4 - f4 | e4 - - _ _ e4 | e4 - g4 c5 - g4 | b4 - d5 b4 - g4 | a4 - e4 d4 - c4 | b3 - _ d5 d5 _" },
    c: { chords: "Em Em C G Em Am D7 D7", tune: "e5 - - b4 - - | g4 - a4 b4 - - | c5 - - e5 - - | d5 - - _ _ d5 | e5 - - g5 - - | e5 - d5 c5 - - | a4 - b4 c5 - a4 | d5 - - d5 c5 a4",
      alt: "g4 - - g4 - - | e4 - f#4 g4 - - | e4 - - g4 - - | b4 - - g4 g4 _ | g4 - - b4 - - | c5 - b4 a4 - - | f#4 - g4 a4 - f#4 | f#4 - - _ _ _" } },
  // Offene See: der Kaloriencalypso, auf leeren Fässern
  calypso: { steps: 8, long: .17, loud: .87, soft: 5200, turns: true, waves: ["steel"], alto: ["pluck"], bass: "1..5..8.", chop: "..x...x.", kick: "x...x...", snap: "...x..x.", hat: "x.xxx.xx", fill: "x..x..rx", form: "abac",
    a: { chords: "F/C7 F F/C7 F Bb F C7 F", tune: "a4 f4 c5 d5 - bb4 g4 - | f4 - _ c5 _ c5 a4 _ | a4 f4 c5 d5 - bb4 g4 - | f4 - _ a4 _ c5 f5 _ | d5 - f5 d5 - bb4 _ d5 | c5 - f5 c5 - a4 _ c5 | bb4 - c5 bb4 - g4 _ e4 | f4 - _ c5 _ f5 _ _",
      alt: "_ _ _ _ _ _ _ _ | _ _ _ a4 _ a4 f4 _ | _ _ _ _ _ _ _ _ | _ _ _ f4 _ a4 c5 _ | bb4 - d5 bb4 - f4 _ bb4 | a4 - c5 a4 - f4 _ a4 | g4 - g4 g4 - e4 _ c4 | c4 - _ a4 _ c5 _ _" },
    b: { chords: "Bb F C7 F Bb F/Dm Gm/C7 F", tune: "f5 - d5 f5 - d5 bb4 _ | c5 - a4 c5 - a4 f4 _ | e5 - c5 e5 - c5 bb4 g4 | a4 - c5 a4 - _ _ c5 | d5 - f5 g5 - f5 d5 _ | c5 - f5 a5 - f5 d5 _ | bb4 - d5 g5 - e5 c5 _ | f5 - - _ _ _ _ _",
      alt: "d5 - bb4 d5 - bb4 f4 _ | a4 - f4 a4 - f4 c4 _ | c5 - g4 c5 - g4 g4 e4 | f4 - a4 f4 - _ _ a4 | bb4 - d5 bb4 - d5 bb4 _ | a4 - c5 f5 - c5 a4 _ | g4 - bb4 bb4 - c5 e4 _ | a4 - - c5 _ a4 f4 _" },
    c: { chords: "Dm/A* Dm Gm/D* Gm C7 F/Dm Gm C7", tune: "f5 d5 a5 bb5 - g5 e5 - | d5 - _ a4 _ a4 f4 _ | bb4 g4 d5 eb5 - c5 a4 - | g4 - _ bb4 _ d5 g5 _ | e5 - g5 e5 - c5 _ bb4 | a4 - c5 f5 - d5 a4 _ | bb4 - d5 g5 - d5 bb4 _ | c5 _ c5 _ c5 _ e5 g5" } },
  // Kap im Nebel: Schleichmusik für Nebelhorn und singende Säge
  fog: { steps: 8, long: .235, loud: .8, swing: .14, soft: 2600, waves: ["ghost"], alto: ["horn"], comp: "pluck", bass: "1...5...", chop: "..x...x.", kick: "x.......", snap: ".......x", hat: "..x...x.", form: "aab",
    a: { chords: "Am E* Am E7 Am Dm Dm/E7 Am", tune: "c5 _ a4 _ e5 - _ _ | f5 _ d5 _ b4 - _ _ | a4 - _ _ _ _ _ _ | _ _ e5 d#5 d5 _ b4 _ | c5 _ a4 _ e5 - _ _ | f5 _ d5 _ a5 - _ _ | f5 - d5 _ b4 - g#4 _ | a4 - _ _ _ _ _ _",
      alt: "_ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ e3 - - - - _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ e3 - _ a3>e3 - -" },
    b: { chords: "F F C C Dm Dm E* E*", alto: ["pluck"], chop: "", tune: "c5 - - - f5 - - - | a5 - - - - - _ _ | g5 - - - e5 - - - | c5 - - - - - _ _ | d5 - f5 - a5 - - - | f5 - - - d5 - - _ | e5 - - - g#5 - - - | b5>e5 - - - _ _ _ _",
      alt: "_ _ a4 _ c5 _ a4 _ | _ _ c5 _ f4 _ a4 _ | _ _ g4 _ c5 _ g4 _ | _ _ e4 _ g4 _ e4 _ | _ _ a4 _ f4 _ a4 _ | _ _ a4 _ f4 _ a4 _ | _ _ b4 _ e4 _ b4 _ | _ _ _ _ e4 f4 e4 d#4" } },
  // Kurkonzert in Bad Klischee. Wer klickt, macht einen Galopp daraus
  spa: { steps: 8, long: .24, loud: .87, soft: 5000, fast: 2, climb: 2, turns: true, waves: ["flute"], alto: ["pluck"], comp: "pluck", bass: "1...5...", chop: "..x...x.", form: "abac", build: [{}, { kick: "x...x...", hat: "..x...x." }, { kick: "x...x...", snap: "..x...x.", hat: "x.x.x.x.", fill: "..x...rr" }],
    a: { chords: "G C/D7 G D7 G C/Am D7 G", tune: "b4 _ g4 _ d5 - - _ | e5 _ c5 _ a4 - - _ | g4 b4 d5 g5 d5 _ b4 _ | a4 c5 f#5 a5 f#5 _ d5 _ | b4 _ g4 _ d5 - - _ | e5 _ g5 _ c6 - - _ | b5 a5 f#5 d5 c5 _ a4 _ | g4 _ g4 _ g4 _ _ _",
      alt: "_ _ _ _ _ d5 b4 _ | _ _ _ _ _ c5 a4 _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ d5 b4 _ | _ _ _ _ _ c5 e5 _ | _ _ _ _ _ _ _ _ | b3 _ b3 _ b3 _ g5 _" },
    b: { chords: "D A7 D D7 G C G/D7 G", tune: "f#5 _ a5 _ f#5 d5 _ _ | e5 _ g5 _ e5 c#5 _ _ | d5 f#5 a5 d6 a5 _ f#5 _ | a5/b5 a5/b5 a5 _ f#5 _ c5 _ | b4 d5 g5 b5 g5 _ d5 _ | c5 e5 g5 c6 g5 _ e5 _ | d5 _ b4 _ c5 _ a4 _ | g4 _ b4 _ g4 _ _ _",
      alt: "d5 _ f#5 _ d5 a4 _ _ | c#5 _ e5 _ c#5 a4 _ _ | f#4 _ _ _ f#5 _ d5 _ | f#5 _ f#5 _ d5 _ a4 _ | _ _ _ _ d5 _ b4 _ | _ _ _ _ e5 _ c5 _ | b4 _ g4 _ a4 _ f#4 _ | d4 _ d4 _ b3 _ _ _" },
    c: { chords: "C C G7 G7 Dm G7 C D7", tune: "e5 - - c5 d5 - e5 - | g5 - - - e5 - - _ | f5 - - d5 e5 - f5 - | a5 - g5 - d5 - - _ | f5 - - e5 d5 - a4 - | b4 - d5 - g5 - f5 - | e5 - - - c5 - - _ | d5 - c5 - a4 - f#4 -",
      alt: "_ _ _ _ _ _ _ _ | _ _ _ _ _ g4 c5 _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ b4 g4 _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ g4 e4 _ | _ _ _ _ _ _ _ _" } },
  // „Ihr Klick ist uns wichtig.“ Die Warteschleife, am Telefon. Mit jedem Klick hält sie es schlechter aus
  lift: { steps: 8, long: .25, loud: .85, soft: 2300, fast: 1.9, climb: 5, mad: true, waves: ["vibe"], alto: ["flute"], bass: "1..15..5", chop: "x..x..x...x..x..", kick: "x..xx..x", form: "abac", build: [{}, { hat: "x.x.x.x." }, { hat: "xxxxxxxx", snap: "..x..r.x" }],
    a: { chords: "F^7 F^7 Gm7 C7 F^7 Dm7 Gm7 C7", tune: "a4 - f4 c5 - - _ _ | _ _ _ _ _ _ _ _ | d5 - bb4 g4 - - _ _ | _ _ _ _ _ _ _ _ | f4 - _ a4 c5 - e5 - | f5 - - e5 d5 - c5 - | d5 - _ bb4 g4 - bb4 - | c5 - - - _ _ _ _",
      alt: "_ _ _ _ _ _ _ _ | _ _ c5 _ e5 - c5 _ | _ _ _ _ _ _ _ _ | _ _ g4 _ bb4 - g4 _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ g5 _ e5 _" },
    b: { chords: "Bb^7 Bb^7 Am7 Dm7 Gm7 C7 F^7 C7", tune: "d5 - f5 a5 - - _ _ | _ _ f5 _ d5 - bb4 _ | c5 - e5 g5 - - _ _ | _ _ f5 _ d5 - a4 _ | bb4 - d5 f5 - - _ _ | _ _ e5 _ c5 - bb4 _ | a4 - - - f4 - - - | g4 - - - _ _ _ _",
      alt: "bb4 - - - - - - _ | _ _ _ _ _ _ _ _ | a4 - - - - - - _ | _ _ _ _ _ _ _ _ | g4 - - - - - - _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ g5 _ e5 _" },
    c: { chords: "Am7 D7 Gm7 C7 Am7 D7 Gm7 C7", tune: "e5 - - - c5 - e5 - | f#5 - - - d5 - - _ | d5 - - - bb4 - d5 - | e5 - - - c5 - - _ | g5 - - e5 c5 - - _ | f#5 - - d5 c5 - - _ | f5 - - d5 bb4 - - _ | e5 - - c5 bb4 - g4 -" } },
  // Rechenzentrum 1978: Glitzerkugel, braune Tapete, in der Mitte piept der Großrechner
  seventies: { steps: 8, long: .25, soft: 4200, fast: 1.6, climb: 3, waves: ["strings"], alto: ["brass"], comp: "wah", low: "synth", bass: "18181818", chop: ".x..x..x", kick: "x.x.x.x.", snap: "..x...x.", hat: ".x.x.x.x", fill: "..x.x.rr", form: "abac", build: [{}, { hat: ".o.o.o.o" }, { hat: "xoxoxoxo", chop: ".x.xx.xx" }],
    a: { chords: "Dm7 G Dm7 G Bb C Dm7 A7", tune: "f5 d5 _ a5 - _ _ _ | b5 g5 _ e5 - _ _ _ | d5 - _ c5 d5 _ f5 _ | d5 - _ b4 _ d5 _ _ | d5 _ f5 _ bb5 - - _ | e5 _ g5 _ c6 - - _ | a5/c6 a5 f5 d5 f5 _ d5 _ | c#5 _ e5 _ g5 _ e5 _",
      alt: "_ _ _ _ _ a4 c5 _ | _ _ _ _ _ b4 d5 _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ g4 b4 | f4 _ _ f4 _ _ _ _ | g4 _ _ g4 _ _ _ _ | a4 _ _ _ a4 _ _ _ | a4 _ _ a4 _ _ a4 _" },
    b: { chords: "Bb C Am Dm Bb C A7 A7", tune: "f5 - - - d5 - f5 - | e5 - - - c5 - e5 - | c5 - - - e5 - c5 - | d5 - - - a4 - - _ | d5 - f5 - bb5 - a5 - | g5 - e5 - c5 - e5 - | a5 - - - g5 - - - | e5 - c#5 - a4 b4 c#5 e5",
      alt: "bb4 - - - bb4 - d5 - | g4 - - - g4 - c5 - | a4 - - - c5 - a4 - | f4 - - - f4 - - _ | bb4 - d5 - f5 - f5 - | e5 - c5 - g4 - c5 - | c#5 - - - c#5 - - - | c#5 - a4 - _ _ _ _" },
    c: { chords: "Dm7 Dm7 G G Dm7 Dm7 G A7", waves: ["blip"], chop: "", tune: "d5 _ d5 _ _ a5 _ _ | _ _ f5 _ d5 _ _ _ | d5 _ d5 _ _ b5 _ _ | _ _ g5 _ d5 _ _ _ | d5/d5 d5 _ f5/f5 f5 _ a5/a5 a5 | c6 _ a5 _ f5 _ d5 _ | b5/b5 b5 _ g5/g5 g5 _ d5/d5 d5 | e5 _ c#5 _ a4 _ _ _" } },
  // Endgegner Noreply: eine Habanera, die nach dem Signalton nicht zuhört
  noreply: { steps: 8, long: .19, soft: 4200, waves: ["brass"], alto: ["blip"], bass: "1..51.5.", chop: "..xx..x.", kick: "x..xx.x.", snap: "......x.", fill: "x..xrrrr", form: "aab",
    a: { chords: "Gm D* Gm D7 Gm Cm D7 Gm", tune: "bb4 _ g4 _ d5 - - _ | eb5 _ c5 _ a4 - - _ | g4 _ g4 a4 bb4 _ d5 _ | c5 - bb4 - a4 _ _ _ | bb4 _ g4 _ d5 - - _ | eb5 _ c5 _ g5 - - _ | f#5 _ d5 _ c5 _ a4 _ | g4 _ _ g4 g4 _ _ _",
      alt: "_ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ d6 _ d6 | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ d6 -" },
    b: { chords: "Eb Bb Cm D7 Eb Bb Cm D7", alto: ["brass"], tune: "g5 - - eb5 bb4 - eb5 - | f5 - - d5 bb4 - d5 - | eb5 - - c5 g4 - c5 - | d5 - - - a4 - f#4 - | g5 _ g5 _ bb5 _ g5 _ | f5 _ f5 _ bb5 _ f5 _ | eb5 _ c5 _ g5 _ eb5 _ | d5 c5 bb4 a4 d5 _ _ _",
      alt: "bb4 - - g4 g4 - g4 - | bb4 - - bb4 f4 - f4 - | g4 - - g4 eb4 - eb4 - | f#4 - - - f#4 - d4 - | eb5 _ eb5 _ g5 _ eb5 _ | d5 _ d5 _ f5 _ d5 _ | c5 _ g4 _ eb5 _ c5 _ | f#4 _ _ _ f#4 _ _ _" } },
  // Endgegner Datenschutz: säuselt wie eine Spieluhr, dann kommt das Kleingedruckte, und nach jedem Absatz macht es zweimal klick
  consent: { steps: 8, long: .2, loud: .7, soft: 4200, waves: ["box"], alto: ["blip"], comp: "pluck", bass: "1...5...", chop: "..x...x.", kick: "x.......", form: "aab",
    a: { chords: "F/Bb F Gm/C7 F Dm/Gm Gm/C7 Dm/Bb C7", tune: "a5 f5 c6 d6 bb5 g5 f5 _ | a5 - - - c6 - - _ | bb5 g5 d6 d6 c6 bb5 g5 _ | a5 - - - f5 - - _ | f5 d5 a5 a5 bb5 a5 g5 _ | bb5 g5 d6 d6 e6 d6 c6 _ | d6 - a5 - bb5 - d6 - | c6 - - bb5 a5 g5 _ _",
      alt: "_ _ _ _ _ _ _ _ | _ _ _ _ _ _ f5/a5 _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ f5/a5 _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ e5/g5 _" },
    b: { chords: "Dm Dm A7 A7 Dm Bb/Gm A7 Dm/C7", waves: ["reed"], comp: "", bass: "1.1.1.15", chop: "x.x.x.xx", kick: "x..xx.x.", snap: "......x.", fill: "x.x.xrrr", tune: "d5 d5 d5 d5 d5 d5 e5 f5 | d5 d5 d5 d5 a4 _ _ _ | c#5 c#5 c#5 c#5 c#5 c#5 d5 e5 | c#5 c#5 c#5 c#5 a4 _ _ _ | d5 d5 e5 f5 a5 a5 g5 f5 | bb5 bb5 a5 bb5 g5 - - _ | a5 - g5 - e5 - c#5 - | d5 _ a4 _ c5 _ e5 _",
      alt: "_ _ _ _ _ _ _ _ | _ _ _ _ _ _ d5/a5 _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ c#5/a5 _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ d5/g5 _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _" } },
  // Endgegner Modem und Großrechner: wählt sich ein, pfeift, und dann ist besetzt
  modem: { steps: 8, long: .18, soft: 3800, fast: 1.4, climb: 2, waves: ["blip"], alto: ["ghost"], low: "synth", bass: "1.1.1.15", chop: "x.x.x.xx", kick: "x.x.x.x.", snap: "......xx", fill: "x.x.xrrr", form: "aab",
    a: { chords: "Em/Am Em Em/Am Em Am Em C/B7 Em", tune: "g5 e5 b5 c6 a5 f#5 e5 _ | e5/e5 e5 _ _ b4/b4 b4 _ _ | g5 e5 b5 c6 a5 f#5 e5 _ | e5/e5 e5 _ _ g5/g5 g5 _ _ | c6 a5 e5 c5 e5 _ a5 _ | b5 g5 e5 b4 e5 _ g5 _ | g5 e5 c5 _ d#5 f#5 b5 _ | e5 _ e5 _ e5 _ _ _",
      alt: "_ _ _ _ _ _ _ _ | _ _ b5>e5 - _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ b5>g5 - _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ e4>e5 - _" },
    b: { chords: "C C G G Am Am B7 B7", tune: "_ _ _ _ _ _ _ _ | c5/e5 g5/c6 g5/e5 c5 g4 _ _ _ | _ _ _ _ _ _ _ _ | g5/b5 d6/b5 g5/d5 b4 d5 _ _ _ | _ _ _ _ _ _ _ _ | a4/c5 e5/a5 e5/c5 a4 e5 _ _ _ | f#5 _ d#5 _ b4 _ d#5 _ | f#5 a5 f#5 d#5 b4 _ _ _",
      alt: "e5>g5 - - - g5>e5 - - - | _ _ _ _ _ _ _ _ | d5>g5 - - - b5>g5 - - - | _ _ _ _ _ _ _ _ | c5>e5 - - - a5>e5 - - - | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _" } },
  // Dosenwall: Dieters Marsch. Erst pfeift eine Dose im Dunkeln, dann kommt das Blech, dann alles, was scheppert
  march: { steps: 8, long: .25, soft: 5000, waves: ["brass"], alto: ["brass"], bass: "1...5...", chop: "..x...x.", kick: "x...x...", snap: "x.rxx.rx", fill: "x.rxrrrr", form: "aab",
    build: [{ long: .27, waves: ["fife"], alto: [], bass: "1.......", chop: "", snap: "x...x.r.", fill: "x...x.rr" }, {}, { long: .23, waves: ["brass", "piccolo"], bass: "1.5.1.5.", chop: ".x.x.x.x", kick: "x.x.x.x.", hat: "o...x..." }],
    a: { chords: "C/Dm C/G7 C/Dm G7 F/C Dm/G7 C/G7 C", tune: "e5 -/c5 g5 - a5 -/f5 d5 - | c5 - _ c5/c5 d5 _ g4 _ | e5 -/c5 g5 - a5 -/f5 d5 - | g5 - _ _ g4/a4 b4/c5 d5/e5 f5 | a5 -/f5 c5 - g5 -/e5 c5 - | f5 -/d5 a4 - b4 -/d5 g5 - | e5 -/c5 g5 - f5 -/d5 b4 - | c5 - g4 - c5 - _ _",
      alt: "c5 -/g4 e5 - f5 -/d5 a4 - | e4 - _ e4/e4 b4 _ d4 _ | c5 -/g4 e5 - f5 -/d5 a4 - | b4 - _ _ _ _ _ _ | f5 -/c5 a4 - e5 -/c5 g4 - | d5 -/a4 f4 - g4 -/b4 d5 - | c5 -/g4 e5 - d5 -/b4 g4 - | e4 - e4 - e4 - _ _" },
    b: { chords: "Am E7 F C Dm C D7 G7", tune: "c5 - - -/b4 a4 - e5 - | d5 - - -/c5 b4 - - _ | c5 - - -/d5 c5 - f5 - | e5 - - - - - _ _ | f5 - - -/e5 d5 - a5 - | g5 - - -/f5 e5 - c5 - | d5 -/e5 f#5 - a5 -/f#5 d5 - | g5 - f5 - d5 - b4 -",
      alt: "_ _ e4/e4 e4 _ _ _ _ | _ _ g#4/g#4 g#4 _ _ g#4/g#4 g#4 | _ _ a4/a4 a4 _ _ _ _ | _ _ g4/g4 g4 _ _ g4/g4 c5 | _ _ a4/a4 a4 _ _ _ _ | _ _ c5/c5 c5 _ _ _ _ | f#4 -/a4 d5 - f#5 -/d5 a4 - | b4 - d5 - b4 - g4 -" } },
  // Der allerletzte Gegner: das Püree. Dieters Motiv in Moll, dann Shanty, Kurkonzert und Polka, dann alles in einem Topf
  mash: { steps: 8, long: .17, soft: 4600, waves: ["brass"], alto: ["square"], bass: "1.1.1.15", chop: "x.x.x.xx", kick: "x.x.x.x.", snap: "..x...x.", fill: "..x.xrrr", form: "aaskpcc",
    a: { chords: "Cm G* Cm G7 Cm/Fm Fm G* Cm", waves: ["brass", "choir"], tune: "eb5 _ c5 _ g5 - - _ | ab5 _ f5 _ d5 - - _ | c5 _ c5 d5 eb5 _ g5 _ | f5 _ d5 _ b4 _ g4 _ | eb5 c5 g5 ab5 f5 d5 c5 _ | ab5 f5 c6 ab5 f5 _ c5 _ | b5 g5 d5 b4 d5 _ f5 _ | c5 _ _ c5 c5 _ _ _" },
    s: { chords: "F C", waves: ["reed"], alto: ["reed"], bass: "1..5..5.", chop: "..x..x..", kick: "x..x..x.", snap: "", tune: "a5 - a5 a5 - g5 _ _ | g5 - e5 c5 - e5 _ _", alt: "f5 - f5 f5 - e5 _ _ | e5 - c5 g4 - c5 _ _" },
    k: { chords: "C G7", waves: ["flute"], alto: ["pluck"], bass: "1...5...", chop: "..x...x.", kick: "", snap: "", tune: "c5 e5 g5 c6 g5 _ e5 _ | d5 f5 b5 d6 b5 _ g5 _", alt: "_ _ _ _ e5 _ c5 _ | _ _ _ _ g5 _ d5 _" },
    p: { chords: "C/G7 G7", waves: ["square"], chop: ".x.x.x.x", bass: "1.1.1.5.", tune: "e5 c5 g5 a5 f5 d5 c5 _ | d5 f5 d5 b4 d5 _ g4 _" },
    c: { chords: "C F G7 C Am Dm G7 C", hat: "o...x...", tune: "e5 - c5 - g5 - - - | a5 - f5 - - - _ _ | d5 - - - - - _ _ | c5 - - - - - g5 - | c6 - a5 - e5 - - - | f5 - d5 - a5 - - - | b5 - g5 - d5 - f5 - | c6 - g5 - c5 - _ _",
      alt: "e4 g4 e4 c4 e4 _ g4 _ | a4 c5 a4 f4 a4 _ f4 _ | d4 f4 d4 b3 d4 _ g3 _ | c4 e4 g4 e4 c4 _ e4 _ | a4 c5 a4 e4 a4 _ c5 _ | f4 a4 f4 d4 f4 _ a4 _ | d4 f4 g4 b4 g4 _ d4 _ | e4 g4 e4 c4 e4 _ _ _" } },
  // Kantine: Bossa nova mit Besteck, und niemand hört hin
  bossa: { steps: 8, long: .21, loud: .8, soft: 3400, waves: ["flute"], alto: ["pluck"], comp: "pluck", bass: "1..55..1", chop: "..x..x.x.x..x.x.", kick: "x..xx..x", snap: "x..x..x...x..x..", hat: "x.xxx.xx", form: "aab",
    a: { chords: "Bb^7 Gm7 Cm7 F7 Bb^7 Gm7 Cm7/F7 Bb^7", tune: "d5 - - bb4 - - f5 - | g5 - - eb5 - c5 bb4 - | _ c5 _ eb5 - g5 - - | a4 - - c5 - eb5 - _ | d5 - - bb4 - - f5 - | g5 - - bb5 - a5 g5 - | eb5 - g5 - f5 - c5 - | d5 - - - - _ _ _",
      alt: "f4 - - - - - - _ | d4 - - - - - - _ | eb4 - g4 - _ _ _ _ | _ _ _ _ _ _ _ a4 | f4 - - - - - - _ | d4 - - - - - - _ | c4 - - - eb4 - - - | _ _ _ _ _ f5 d5 bb4" },
    b: { chords: "Eb^7 Ebm7 Dm7 G7 Cm7 F7 Bb^7 F7", waves: ["vibe"], alto: ["flute"], tune: "g5 - - - bb5 - g5 - | f#5 - - - eb5 - - _ | f5 - - - a5 - f5 - | d5 - - - b4 - - _ | eb5 - - d5 eb5 - g5 - | f5 - - eb5 c5 - a4 - | bb4 - d5 - f5 - a5 - | a5 - g5 - f5 - eb5 -",
      alt: "bb4 - - - d5 - bb4 - | bb4 - - - f#4 - - _ | a4 - - - c5 - a4 - | f4 - - - d4 - - _ | g4 - - _ g4 - eb5 - | a4 - - _ a4 - f4 - | d4 - f4 - bb4 - d5 - | c5 - _ _ a4 - _ _" } },
  // Landkarte: eine Spieluhr
  map: { steps: 8, long: .28, loud: .65, waves: ["box"], alto: ["pluck"], comp: "pluck", bass: "1...5...", chop: "..x...x.", form: "ab",
    a: { chords: "D G/A7 D A7 Bm G Em/A7 D", tune: "f#5 - d5 - a5 - - - | b5 - g5 - e5 - - - | d5 - - - f#4 - a4 - | e5 - - - - - _ _ | f#5 - d5 - b4 - - - | g5 - d5 - b4 - - - | e5 - g5 - c#5 - e5 - | d5 - - - - - _ _",
      alt: "_ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ c#5 _ a4 _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ a4 _ f#4 _ d4 _" },
    b: { chords: "G D Em A7 G D/Bm Em/A7 D", tune: "b4 - d5 - g5 - - - | a5 - f#5 - d5 - - - | g5 - e5 - b4 - - - | a4 - c#5 - e5 - - - | g5 - - - d5 - g5 - | f#5 - - - d5 - b4 - | e5 - - - c#5 - a4 - | d5 - - - - - _ _",
      alt: "_ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ f#4 _ a4 _ d5 _" } },
  // Abspann: Dieters Motiv, satt und langsam
  credits: { steps: 8, long: .36, loud: .7, soft: 3800, waves: ["organ"], alto: ["strings"], comp: "pluck", bass: "1...5...", chop: "..x...x.", form: "ab",
    a: { chords: "C F/G7 C/Am Dm/G7 Em/Am F/G7 C/F C", tune: "e5 - c5 - g5 - - - | a5 - f5 - d5 - - - | c5 - - - e5 - c5 - | a4 - d5 - b4 - - - | g5 - e5 - c5 - e5 - | a5 - c6 - b5 - g5 - | e5 - g5 - a5 - f5 - | e5 - d5 - c5 - - -",
      alt: "g4 - - - e4 - - - | f4 - - - b4 - - - | g4 - - - c5 - a4 - | f4 - - - g4 - - - | b4 - - - a4 - - - | c5 - - - d5 - - - | c5 - - - c5 - - - | g4 - f4 - e4 - - -" },
    b: { chords: "Am Em F C Dm Am D7 G7", tune: "c5 - - b4 a4 - e5 - | g5 - - e5 b4 - - - | a4 - - c5 f5 - a5 - | g5 - - e5 c5 - - - | f5 - - e5 d5 - a4 - | c5 - - d5 e5 - - - | f#5 - - e5 d5 - c5 - | b4 - - - d5 - - -",
      alt: "e4 - - - c4 - - - | b3 - - - g4 - - - | f4 - - - a4 - - - | e4 - - - e4 - - - | a4 - - - f4 - - - | a4 - - - c5 - - - | a4 - - - f#4 - - - | g4 - - - f4 - - -" } },
};
// Endgegner in der Maschine: derselbe Tango, nur hat jetzt die Posaune Magensäure, und in Takt 10 grummelt Dieter mit
SONGS.gall = { ...SONGS.tango, long: .174, loud: .82, soft: 4200, waves: ["strings"], alto: ["brass"], bass: "1.151.15", snap: "......rx", chords: "Dm Dm Gm Dm A7 A7 Dm Dm Gm Dm A* Dm Bb Gm A7 Dm",
  alt: "_ _ _ _ _ _ _ _ | _ _ _ _ f4 - d4 - | d4 - - - d4 - - - | a4 - f4 - d4 - - - | e4 - - - g4 - - - | c#4 - - - e4 - - - | d4 - - - f4 - - - | a4 - - - _ _ _ _ | " +
    "g4 - d4 - bb4 - - - | f4 - d4 - a4 - - - | bb4 - g4 - e4 - - - | d4 - - - _ _ _ _ | f4 - d4 - bb4 - - - | g4 - - - bb4 - - - | c#4 - - - a3 - e4 - | d4 - _ a3 d4 - _ _" };
/* Einmal durch, dann ist Schluss */
const JINGLES = {
  win: { steps: 8, long: .125, loud: .32, waves: ["brass"], alto: ["brass"], chords: "C/G7 C C", bass: "1...1...1..11...........", snap: "x..xrrrrx..xr...........", hat: "........o...o...........",
    tune: "e5 c5 g5 a5 f5 d5 - - | c6 _ _ g5 c6 - - - | - - - - _ _ _ _", alt: "c5 g4 e5 f5 d5 b4 - - | e5 _ _ e5 g5 - - - | - - - - _ _ _ _" },
  // Der Posaune geht die Luft aus, und unten fällt etwas in den Eimer
  lose: { steps: 8, long: .2, loud: .32, waves: ["brass"], alto: ["steel"], chords: "Cm/G* Cm", bass: "1...1...1.......", tune: "eb4 c4 g4 ab4 - f4 d4 - | c4>g3 - - - - _ _ _", alt: "_ _ _ _ _ _ _ _ | _ _ _ _ _ _ c5/c6 _" },
  // Zum Feuerwerk
  gala: { steps: 8, long: .135, loud: .34, waves: ["brass", "piccolo"], alto: ["brass"], chords: "C C F/G7 C F/G7 C C", bass: "1...1...1...5...1...1...1...5...1..11..11.5.1.1.1.......", kick: "x...x...".repeat(5) + "x" + ".".repeat(15), snap: "rrrrx.rrx...x.rrx...x.rrx...x.rrx..xx..xx.rrrrrrx.......", hat: "........o...............o...............o.......o.......",
    tune: "g4/g4 g4 c5 - g4/g4 g4 e5 - | e5 - c5 - g5 - - - | a5 - f5 - d5 - - - | c5 - e5 - g5 - c6 - | a5 -/a5 c6 - b5 -/b5 d6 - | c6 - - - - - - - | - - - - _ _ _ _",
    alt: "e4/e4 e4 g4 - e4/e4 e4 c5 - | c5 - g4 - e5 - - - | f5 - c5 - b4 - - - | g4 - c5 - e5 - g5 - | f5 -/f5 a5 - g5 -/g5 b5 - | g5 - - - e5 - - - | - - - - _ _ _ _" },
};
const pair = (wave, loud) => ({ tones: [[.996, loud, wave], [1.004, loud, wave]] });
/* Klangfarben. tones: [Vielfaches, Lautstärke, Welle, höchstens so viele Sekunden], hold: Dieser Anteil klingt voll, ring: So viele Sekunden klingt es mindestens, shake: Zittern */
const VOICES = {
  square: pair("square", .13), triangle: pair("triangle", .2), sine: pair("sine", .34), sawtooth: pair("sawtooth", .12), solo: pair("triangle", .35),
  bell: { tones: [[4, .12, "sine", .12]], attack: .004 },   // der Schlegel aufs Holz
  choir: { tones: [[.5, .13, "sawtooth"], [.497, .1, "sawtooth"], [.75, .08, "sawtooth"], [.25, .12, "sawtooth"]], attack: .03 },
  chop: { tones: [[1.004, .1, "square"]], attack: .004 }, wah: { tones: [[1, .1, "sawtooth", .09], [2.01, .05, "sawtooth", .05]] },
  tuba: { tones: [[1, .8, "triangle"]] }, synth: { tones: [[1, .42, "triangle"], [1.005, .1, "sawtooth", .16]] },
  reed: { tones: [[.996, .1, "square"], [1.005, .1, "sawtooth"]], attack: .02, hold: .5 },
  steel: { tones: [[1, .4, "sine"], [2.004, .16, "sine", .22], [4.1, .05, "sine", .07]], ring: .3 },
  pluck: { tones: [[1, .34, "triangle", .22], [2, .1, "sine", .08]], attack: .003 },
  ghost: { tones: [[1, .2, "sine"]], attack: .06, hold: .6, shake: .012 },
  horn: { tones: [[1, .2, "triangle"], [1.008, .08, "sawtooth"]], attack: .08, hold: .7 },
  flute: { tones: [[1, .2, "sine"], [2, .05, "sine"]], attack: .025, hold: .4 },
  vibe: { tones: [[1, .3, "sine"], [4, .07, "sine", .2]], ring: .5 },
  strings: { tones: [[.996, .13, "sawtooth"], [1.005, .13, "sawtooth"]], attack: .04, hold: .5 },
  brass: { tones: [[1, .13, "sawtooth"], [1.004, .11, "sawtooth"], [.5, .03, "square"]], attack: .02, hold: .35 },
  blip: { tones: [[1, .12, "square"]], attack: .004, hold: .5 },
  fife: { tones: [[1, .14, "sine"], [2, .05, "triangle"]], attack: .015, hold: .4 }, piccolo: { tones: [[2, .09, "sine"]], attack: .015, hold: .4 },
  box: { tones: [[1, .36, "sine"], [3.01, .08, "sine", .3], [6.2, .03, "sine", .08]], ring: 1.2 },
  organ: { tones: [[1, .15, "sine"], [2, .06, "sine"], [.5, .06, "triangle"]], attack: .04, hold: .6 },
};
/* von, nach, Sekunden, Lautstärke, Filter */
const DRUMS = { hat: [7000, 9000, .03, .18, "highpass"], snap: [2100, 1300, .07, .42, "bandpass"], kick: [300, 60, .09, .7, "lowpass"] };
const CHORDS = { "": [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], "^7": [0, 4, 7, 11], "*": [0, 4, 7, 10, 13] };   // * ist der Siebener zum Gruseln
const STEPS = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }, hertz = key => 440 * 2 ** ((key - 69) / 12);
const keyOf = name => STEPS[name[0].toLowerCase()] + (name[1] === "#") - (name[1] === "b"), toneOf = name => hertz(12 + keyOf(name) + 12 * name.at(-1));
/** Kurzschrift -> je Schritt Töne als [Beginn im Schritt, Ton, wie viele Schritte, wohin er rutscht]. Pausen haben den Ton 0, da darf improvisiert werden */
function read(text) {
  const words = text.split(/[ |]+/), all = words.flatMap((word, i) => word.split("/").map((name, j, { length }) => [i, name, 1 / length, j / length])), steps = words.map(() => []);
  all.forEach(([i, name, size, off], k) => {
    if (name === "-") return;
    let held = size, m = k + 1;
    for (; all[m]?.[1] === "-"; m++) held += all[m][2];
    const [from, to = from] = name.split(">");
    steps[i].push(name === "_" ? [off, 0, .9 * size, 0] : [off, toneOf(from), held + (all[m % all.length][1] === "_" ? .7 : -.1), toneOf(to)]);
  });
  return steps;
}
function chordOf(name) {
  const root = keyOf(name), kind = name.replace(/^[A-G][#b]?/, ""), tones = CHORDS[kind].map(up => (root + up) % 12).map(key => hertz(key + (key > 9 ? 60 : 72)));   // eng beieinander, zwischen b4 und a5
  const sorted = [...tones].sort((a, b) => a - b);
  return { bass: { 1: hertz(root + (root > 5 ? 36 : 48)), 5: hertz(root + 43), 8: hertz(root + (root > 5 ? 48 : 60)) }, tones: sorted, chop: /[*^]|m7/.test(kind) ? [tones[1], tones[3]] : [sorted[0], sorted.at(-2)] };
}
for (const piece of [...Object.values(SONGS), ...Object.values(JINGLES)]) {
  const parts = piece.form ? [...new Set(piece.form)].map(name => piece[name]) : [piece];
  for (const part of parts) {
    [part.tune, part.alt] = [read(part.tune), part.alt && read(part.alt)];
    part.chords = part.chords.split(" ").map(bar => bar.split("/").map(chordOf));
  }
  piece.plan = (piece.form ? [...piece.form].map(name => piece[name]) : parts).flatMap(part => part.tune.map((_, place) => [part, place]));
}
let song = SONGS.polka, wild = 0, level = 1, wanted = 1, tray = null;

function sing(name, tone, { to = tone, long, loud = 1, ...more }) {
  const { tones, attack = .01, hold, ring = 0, shake } = VOICES[name];
  for (const [times, share, wave, most = 99] of tones) note(tone * times, { to: to * times, long: Math.min(most, Math.max(ring, long)), wave, loud: loud * share, attack, hold, shake, ...more });
}
/** Der wievielte Schritt eines Stücks, und wie lange er dauert. Stücke ohne Abschnitte: In jedem dritten Durchgang spielt die Melodie, was ihr zu den Akkorden gerade einfällt, und in jedem sechsten macht sie Pause. */
function step(piece, count, at, into) {
  const { plan, steps, fast, build, mad } = piece, [part, place] = plan[count % plan.length], round = Math.floor(count / plan.length), beat = place % steps, eager = hurry && into === band;
  if (!beat) level = wanted;
  if (!place) piece.key = 2 ** (Math.round(wild * (piece.climb || 0)) / 12);
  const now = { ...piece, ...part, ...build?.[fast ? Math.floor(wild * (build.length - .01)) : level - 1] }, long = now.long * (eager ? .81 : 1) / (1 + wild * (fast - 1 || 0));
  const sign = name => now[name]?.[place % now[name].length], bar = part.chords[Math.floor(place / steps) % part.chords.length], chord = bar[Math.floor(beat / steps * bar.length)];
  const free = !piece.form && round % 3 === 2, tacet = !piece.form && round % 6 === 4 && into === band, last = now.fill && place >= part.tune.length - steps, crazy = mad ? wild : 0, base = { at: at + (beat % 2 ? long * (now.swing || 0) : 0), into };
  if (sign("bass") > 0) sing(now.low || "tuba", chord.bass[sign("bass")] * piece.key, { ...base, long: long * 1.5 });
  if (sign("chop") === "x") for (const one of chord.chop) sing(now.comp || "chop", one / 2 * piece.key, { ...base, long: long * .55 });
  const some = () => chord.tones[Math.floor(Math.random() * chord.tones.length)] * (Math.random() < .3 ? 2 : 1), voices = now.turns && round % 2 ? [now.alto, now.waves] : [now.waves, now.alto];
  for (const [line, names, loud] of [[part.tune, voices[0], 1], [part.alt, voices[1], .7]]) for (const [off, from, held, to] of names && !tacet && line?.[place] || []) {
    const tone = (free && line === part.tune ? Math.random() < .75 && some() : from) * (from < 700 && Math.random() < crazy * .25 ? 2 : 1);   // verrückt: verschluckt sich nach oben und eiert
    if (tone) for (const name of free && line === part.tune ? ["solo"] : names) sing(name, tone * piece.key, { ...base, at: base.at + off * long, to: tone * (free ? 1 : to / from) * piece.key * (1 - crazy ** 2 * .07 * Math.random()), long: long * held, loud });
  }
  for (const [name, [from, to, short, loud, kind]] of Object.entries(DRUMS)) {
    const hit = name === "hat" && eager ? "x" : last && name === "snap" ? now.fill[beat] : sign(name), many = hit === "r" ? 4 : 1;
    if (/[xro]/.test(hit)) for (let i = 0; i < many; i++) hiss(from, to, { ...base, at: base.at + i * long / many, long: hit === "o" ? .3 : short, loud: loud * (hit === "r" ? .35 + i * .12 : hit === "o" ? .6 : 1), kind });
  }
  return long;
}
/** Blendet aus, samt allem, was schon bestellt war */
function fade(node) {
  node?.gain.setValueAtTime(node.gain.value, audio.currentTime);
  node?.gain.linearRampToValueAtTime(0, audio.currentTime + .06);
}
/** Die Kapelle bekommt für jedes Stück ein eigenes Pult */
function seat() {
  fade(band);
  band = audio.createGain();
  band.gain.value = .27 * (song.loud || 1);
  const muffle = audio.createBiquadFilter();
  muffle.frequency.value = song.soft || 20000;
  band.connect(muffle).connect(desk);
  next = 0;
}
/** Alles, was in der nächsten halben Sekunde klingt, wird vorab bestellt: So stolpert die Musik nicht, wenn es im Bild kracht. */
export function perform(until) {
  while (next < until) next += step(song, beat++, next, band);
}
/** name: was gespielt wird, siehe SONGS. Ohne Namen geht es weiter, wo es aufgehört hat. Ein Tusch, der noch läuft, bricht ab. from: mit dem wievielten Abschnitt es anfängt */
export function music(on, name, from = 0) {
  const piece = SONGS[name] || song, other = piece !== song;
  wished = Boolean(on);
  clearInterval(playing);
  playing = 0;
  if (other) [song, beat] = [piece, piece.form ? [...piece.form.slice(0, from % piece.form.length)].reduce((sum, one) => sum + piece[one].tune.length, 0) : 0];
  if (audio && (other || !on)) seat();
  if (audio) fade(tray);
  tray = null;
  if (!on || !audio) return;
  next = Math.max(next, audio.currentTime + .1);
  playing = setInterval(() => { if (audio?.state === "running") { next = Math.max(next, audio.currentTime + .02); perform(audio.currentTime + .5); } }, 120);
}
/** Nur noch wenige Züge: Die Kapelle wird nervös */
export const rushed = on => { hurry = on; };
/** 0 gemütlich bis 1 außer sich, stufenlos: So schnell und so hoch spielen Kurkonzert, Warteschleife, 1978 und das Modem */
export const mood = much => { wild = Math.min(1, Math.max(0, much || 0)); };
/** Der Marsch in drei Stufen, 1 bis 3. Es wechselt am nächsten Taktstrich. */
export const stage = n => { wanted = Math.min(3, Math.max(1, Math.round(n) || 1)); };

/** Ein Stück als Geräusch, einmal durch. Das geht auch ohne Kapelle. */
function once(piece) {
  if (silent(sounds)) return;
  fade(tray);
  tray = audio.createGain();
  tray.gain.value = piece.loud;
  tray.connect(sounds);
  const full = .27 * (song.loud || 1), from = Math.max(audio.currentTime + .02, busy);
  let at = from;
  for (let i = 0; i < piece.plan.length; i++) at += step(piece, i, at, tray);
  band.gain.setTargetAtTime(full * .2, from, .03);   // die Kapelle spielt so lange leise, meist ist sie in einer anderen Tonart
  band.gain.setTargetAtTime(full, at, .25);
}
export const win = () => once(JINGLES.win);
export const lose = () => once(JINGLES.lose);
/** Zum Feuerwerk, sieben Sekunden */
export const gala = () => once(JINGLES.gala);

// Fleischbeschau: chomp, flap, slam, whoosh, queasy, sob, gong, dial, chant
/** Eine kleine Melodie, die mit jeder Richtigen in Folge klettert und oben im Kreis läuft */
const climb = n => pitch(n < 13 ? n : 8 + [0, 2, 4, 1, 3, 5][n % 6]);
/** Dieter schnappt zu. big: 0 bis 1, je wilder der Akkord */
export const chomp = (n = 1, big = 0) => { note(240, { to: 48, long: .1 + big * .06, loud: .55 }); hiss(2600, 420, { long: .05, loud: .5, sharp: 1.5 }); hiss(1700, 380, { wait: .055, long: .06, loud: .32, sharp: 2 }); clang(climb(n) / 2, .01, .2); if (big > .5) hiss(5200, 900, { long: .16, loud: .2, kind: "highpass" }); };
/** Die Klappe zum Posteingang */
export const flap = (n = 1) => { hiss(900, 2400, { long: .05, loud: .26 }); note(330, { to: 150, wait: .03, long: .05, wave: "square", loud: .09 }); hiss(1500, 600, { wait: .035, long: .035, loud: .34, sharp: 3 }); clang(climb(n), .03, .2); };
/** Ein Stempel, ein Zettel, eine Mail auf dem Brett */
export const slam = (loud = 1) => { note(118, { to: 44, long: .13, loud: .55 * loud }); hiss(900, 160, { long: .06, loud: .5 * loud, kind: "lowpass" }); hiss(3200, 1800, { long: .02, loud: .22 * loud, sharp: 3 }); };
export const whoosh = () => hiss(500, 2600, { long: .1, loud: .16, sharp: 1.4 });
/** Dieter wird schlecht */
export const queasy = () => { burp(.55, .12); note(300, { to: 90, long: .5, wave: "triangle", loud: .16 }); for (let i = 0; i < 4; i++) note(150 + Math.random() * 90, { to: 80, wait: .2 + i * .09, long: .08, loud: .16 }); };
/** Oma ist traurig: eine Geige, die nicht mehr kann */
export const sob = () => { for (const [one, wait, long] of [[659, 0, .2], [622, .18, .2], [494, .36, .5]]) { note(one, { wait, long, wave: "sawtooth", loud: .07, attack: .05, shake: .018 }); note(one * 1.006, { wait, long, wave: "sawtooth", loud: .05, attack: .05 }); } };
/** Eilmeldung: ein Gong aus dem Speisesaal */
export const gong = () => { for (const [one, loud] of [[196, .4], [293, .22], [415, .16], [587, .1], [831, .06]]) note(one, { long: 1.3, loud }); hiss(2400, 500, { long: .25, loud: .2 }); };
/** Das Modem wählt */
export const dial = () => { for (let i = 0; i < 4; i++) note(700 + Math.random() * 600, { wait: i * .06, long: .05, wave: "square", loud: .05 }); hiss(1200, 3800, { wait: .24, long: .3, loud: .14, sharp: 5 }); note(2100, { to: 1200, wait: .26, long: .22, wave: "square", loud: .04 }); };
/** Der Wikingerchor: viermal dasselbe Wort, tief, breit und nicht ganz zusammen */
export const chant = () => { [98, 98, 98, 131].forEach((root, i) => { const wait = i * .34, long = i > 2 ? .6 : .24; for (const [part, loud] of [[1, .13], [1.5, .08], [2, .07], [2.52, .04]]) note(root * part * (.992 + Math.random() * .016), { wait: wait + Math.random() * .03, long, wave: "sawtooth", loud, attack: .03, shake: .01 }); hiss(3400, 2600, { wait, long: .05, loud: .12, sharp: 2 }); hiss(520, 760, { wait: wait + .03, long, loud: .16, sharp: 5 }); }); };
