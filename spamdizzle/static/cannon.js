// Klopskanone, die Regeln: Bretter, Flugbahn, Aufprall, Kalorien. Ohne Bild und Ton, damit sich alles durchrechnen lässt.

export const WIDE = 600, HIGH = 800, MOUTH = { x: 300, y: 84 }, BALL = 10.5, PEG = 16.5, THICK = 8.5, TIN = 62, BODY = 64, LAST = 36, FAR = 1.5;
/** Ab welchem Brett es welchen Zauber gibt. Danach wechseln sie sich ab */
export const WISH = 8, SINCE = { EXPUNGE: 5, SEARCH: 10, COPY: 15, MOVE: 20, FETCH: 25 };
/** Würze: Je weniger noch zu tun ist, desto mehr zählt jeder Treffer */
const GAINS = [[.25, 3], [.6, 2]], WORTH = { spam: 10, mail: 1, spell: 1, quit: 50, dear: 0 }, REST = 800;
/** Was Können bringt: FIRST, wenn der Klops als Erstes Spam trifft, MORE für den dritten und jeden weiteren Spam. Ab EXTRA Spam gibt es je einen Klops dazu */
export const FIRST = 100, MORE = 150, EXTRA = [6, 10], SLOTS = [500, 750, 1000, 750, 500], BLAST = 98, FED = 3;
/** Der Rülpser: Ab Brett BURP pustet Dieter alles, was gerade fliegt, noch einmal hoch. Einer ist da, jeder Klops mit einem Dreier bringt einen dazu, mehr als FULL passen nicht hinein */
export const BURP = 6, FULL = 3;
const GUST = 430, SIDE = 110;
/** Heißt das Ziel „aller Spam“, ergeben sich die letzten: Einzelne zu jagen macht keinen Spaß */
export const YIELD = 2, RANSOM = 100;   // und so viel zahlt jede dafür, dass sie nicht gefressen wird
const SPEED = 640, FALL = 560, BOUNCE = .8, DT = 1 / 300, TURN = Math.PI * 2;

const inside = x => Math.max(BALL, Math.min(WIDE - BALL, x));
/** Zufall, der sich wiederholen lässt */
export const dice = seed => () => { seed = seed + 0x6D2B79F5 | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };

// --- Bausteine für die Bretter. half: halbe Länge, 0 ist ein runder Stift, sonst ein Würstchen in Richtung turn ---

const times = (n, make) => Array.from({ length: n }, (_, i) => make(i)), mod = (a, n) => (a % n + n) % n;
const peg = (x, y, kind = "mail") => ({ x, y, half: 0, turn: 0, kind }), bar = (x, y, half, turn = 0, kind = "mail") => ({ x, y, half, turn: turn * TURN, kind });
const row = (x, y, dx, dy, n) => times(n, i => peg(x + dx * i, y + dy * i)), dash = (x, y, dx, n, half = 14) => times(n, i => bar(x + dx * i, y, half));
const ring = (cx, cy, r, n, from = 0, high = r) => times(n, i => peg(cx + Math.cos((from + i / n) * TURN) * r, cy + Math.sin((from + i / n) * TURN) * high));
const wave = (y, n, high = 16, from = 60, to = 540, late = 0) => times(n, i => peg(from + (to - from) * i / (n - 1), y + Math.sin(i * 1.3 + late) * high));
/** Würstchen dicht an dicht auf einem Bogen von a nach b (Bruchteile einer Umdrehung, 0 ist rechts, .25 unten). gap: Luft dazwischen */
function arc(cx, cy, rx, ry, a, b, half = 14, gap = 3) {
  const fine = 600, at = i => { const w = (a + (b - a) * i / fine) * TURN; return [cx + Math.cos(w) * rx, cy + Math.sin(w) * ry, Math.atan2(Math.cos(w) * ry, -Math.sin(w) * rx)]; };
  const way = [0];
  for (let i = 1; i <= fine; i++) way.push(way[i - 1] + Math.hypot(at(i)[0] - at(i - 1)[0], at(i)[1] - at(i - 1)[1]));
  const whole = b - a >= .999, long = way[fine], step = (half + THICK) * 2 + gap, n = Math.floor((long + (whole ? 0 : gap)) / step);
  return times(n, i => { const goal = long * (i + .5) / n, [x, y, turn] = at(way.findIndex(one => one >= goal)); return { ...bar(x, y, half), turn }; });
}
/** Stifte gleich weit auseinander auf einem Linienzug */
function chain(points, gap) {
  const way = [0], out = [];
  for (let i = 1; i < points.length; i++) way.push(way[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const long = way[way.length - 1], n = Math.round(long / gap);
  for (let k = 0; k <= n; k++) {
    const at = long * k / n, i = Math.max(1, way.findIndex(one => one >= at - .01)), part = (at - way[i - 1]) / (way[i] - way[i - 1]);
    out.push(peg(points[i - 1][0] + (points[i][0] - points[i - 1][0]) * part, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * part));
  }
  return out;
}
const bow = (cx, cy, rx, ry, a, b, gap) => chain(times(90, i => { const w = (a + (b - a) * i / 89) * TURN; return [cx + Math.cos(w) * rx, cy + Math.sin(w) * ry]; }), gap);
/** Was zu dicht an etwas anderem läge, fällt weg */
const spaced = (some, gap = 5) => some.reduce((out, one) => out.some(other => !other.half && !one.half && Math.hypot(other.x - one.x, other.y - one.y) < PEG * 2 + gap) ? out : [...out, one], []);

// --- Bewegung: way sagt, wo ein Stift zu welcher Zeit ist ---

const around = (cx, cy, angle) => one => { const r = Math.hypot(one.x - cx, one.y - cy), at = Math.atan2(one.y - cy, one.x - cx); return time => { const a = angle(time); return [cx + Math.cos(at + a) * r, cy + Math.sin(at + a) * r, one.turn + a]; }; };
const moved = (some, make) => some.map(one => ({ ...one, way: make(one) }));
const spin = (cx, cy, speed, some) => moved(some, around(cx, cy, time => time * speed));
const swing = (cx, cy, wide, speed, late, some) => moved(some, around(cx, cy, time => Math.sin(time * speed + late) * wide));
const sway = (wide, speed, late, some) => moved(some, one => time => [one.x + Math.sin(time * speed + late) * wide, one.y, one.turn]);
const bob = (high, speed, late, some) => moved(some, one => time => [one.x, one.y + Math.sin(time * speed + late) * high, one.turn]);
const march = (speed, low, high, some) => moved(some, one => time => [low + mod(one.x - low + speed * time, high - low), one.y, one.turn]);
const roll = (speed, low, high, some) => moved(some, one => time => [one.x, low + mod(one.y - low + speed * time, high - low), one.turn]);
const pulse = (cx, cy, part, speed, late, some) => moved(some, one => time => { const by = 1 + Math.sin(time * speed + late) * part; return [cx + (one.x - cx) * by, cy + (one.y - cy) * by, one.turn]; });
const blink = (on, off, late, some) => some.map((one, i) => ({ ...one, blink: [on, off, late + i % 2 * (on + off) / 2] }));

// --- Die Motive ---

const flower = (x, y) => ring(x, y, 41, 6, .08);
const isle = (x, y, n = 7) => [...ring(x, y, 74, n, .04, 40).filter(one => one.y > y - 34), bar(x, y - 22, 15, .22), { ...bar(x - 22, y - 46, 11, .92) }, { ...bar(x + 24, y - 45, 11, .08) }];
const bottle = (x, y) => [bar(x - 46, y + 11, 22, .25), bar(x + 46, y + 11, 22, .25), peg(x, y - 62), peg(x - 24, y - 27), peg(x + 24, y - 27), peg(x, y + 14), peg(x - 22, y + 56), peg(x + 22, y + 56)];
/** Ein Werbefenster: oben der Balken, unten lauter Knöpfe, die alle dasselbe tun */
const popup = (x, y) => [...dash(x - 46, y - 62, 46, 3, 13), peg(x - 62, y - 14), peg(x + 62, y - 14), peg(x - 62, y + 40), peg(x, y + 52), peg(x + 62, y + 40)];
const hook = (x, y) => [...row(x, y, 0, 46, 5), ...ring(x - 42, y + 194, 42, 8).slice(1, 5)];
const die = (x, y, n) => [[0, 0], [-34, -34], [34, 34], [34, -34], [-34, 34], [-34, 0], [34, 0]].filter((_, i) => i ? i <= n - n % 2 : n % 2).map(([a, b]) => peg(x + a, y + b));
const grave = (x, y) => [...arc(x, y, 46, 50, .5, 1, 13, 4), bar(x - 46, y + 30, 14, .25), bar(x + 46, y + 30, 14, .25), peg(x, y + 4), peg(x, y + 48)];
const cookie = (x, y, r = 78) => [...arc(x, y, r, r, .03, .85, 14, 6), ...ring(x, y, r * .47, 4, .1)];
const at = () => { const line = times(122, i => { const w = .3 + i / 199 * 9.1, r = 122 + w * 13.5; return [300 + Math.cos(w) * r, 420 + Math.sin(w) * r]; }); return [...ring(300, 420, 64, 6), peg(300, 420), ...chain(line, 57)]; };
const heart = (x, y, s) => chain(times(60, i => { const w = i / 60 * TURN; return [x + 16 * Math.sin(w) ** 3 * s, y - (13 * Math.cos(w) - 5 * Math.cos(2 * w) - 2 * Math.cos(3 * w) - Math.cos(4 * w)) * s]; }), 47);
const arms = (n, from, to, step, bend) => times(n, k => times(Math.floor((to - from) / step) + 1, i => { const w = (k / n + i * bend) * TURN, r = from + i * step; return peg(300 + Math.cos(w) * r, 430 + Math.sin(w) * r); })).flat();
/** Rund um einen Endgegner: Regale, ein Ablagekorb, eine Brandung */
const ARENAS = [
  () => [...row(48, 200, 0, 74, 7), ...row(552, 200, 0, 74, 7), ...row(108, 240, 0, 148, 3), ...row(492, 240, 0, 148, 3), ...row(150, 655, 75, 0, 5), ...row(112, 595, 376, 0, 2)],
  () => [...bow(300, 410, 235, 230, .08, .42, 60), ...bow(300, 410, 235, 215, .56, .67, 60), ...bow(300, 410, 235, 215, .83, .94, 60), ...bow(300, 410, 165, 165, .06, .44, 62), ...row(48, 640, 58, 40, 2), ...row(552, 640, -58, 40, 2), ...row(48, 420, 0, 80, 2), ...row(552, 420, 0, 80, 2)],
  () => [...[0, 1, 2].flatMap(i => [...bob(16, 1.2, i, wave(560 + i * 62, 6, 8, 45 + i % 2 * 22, 555 - i % 2 * 22, i))]), ...row(44, 215, 0, 78, 4), ...row(556, 215, 0, 78, 4), ...row(84, 254, 0, 78, 3), ...row(516, 254, 0, 78, 3), peg(170, 215, "spring"), peg(430, 215, "spring")],
];

/** Alle Bretter der Reihe nach. place: wo in der Verdauung (cannon-view.js malt danach den Hintergrund), was dort herumliegt, wurde einmal verschluckt, balls: Klopse, spam und sorts: wie viel und was,
 * need, triples, points, titles, boss: das Ziel, wenn es nicht „aller Spam“ ist. titles: so viele verschiedene Betreffzeilen. locks: Kettenbriefe (links: so viele Schlösser hängen dran), masks: verkleidet als Post,
 * dears: Omas Briefe, spread: Newsletter leiten sich weiter, magnets: [x, y, Weite, Zug], pipes: je zwei Enden, fog: Nebelbänke */
const BOARDS = [
  { place: 0, balls: 7, spam: 9, sorts: [1, 5], pegs: () => [...wave(265, 6), ...wave(380, 5, 16, 105, 495, 1), ...wave(495, 6, 16, 60, 540, 2), ...wave(610, 5, 16, 105, 495, 3)] },
  { place: 0, balls: 7, spam: 8, sorts: [5, 1, 2], pegs: () => [...arc(300, 345, 118, 112, .5, 1, 14, 5), ...row(182, 385, 0, 58, 4), ...row(418, 385, 0, 58, 4), ...dash(255, 385, 45, 3, 13), ...row(240, 470, 60, 0, 3), ...row(240, 560, 60, 0, 3),
    ...row(75, 260, 0, 105, 4), ...row(525, 260, 0, 105, 4), ...row(130, 655, 113, 0, 4)] },
  { place: 1, balls: 11, triples: 3, spam: 18, sorts: [1, 5], tight: true, pegs: () => [[130, 275], [470, 275], [300, 395], [125, 520], [475, 520], [300, 625]].flatMap(([x, y]) => flower(x, y)) },
  { place: 1, balls: 8, spam: 10, locks: 2, sorts: [4, 2, 1], pegs: () => [...isle(135, 300), ...isle(450, 345), ...isle(190, 525), ...isle(455, 610), peg(300, 250), peg(320, 440), peg(300, 660), peg(60, 420), peg(60, 640)] },
  { place: 1, balls: 7, spam: 9, locks: 3, sorts: [2, 5, 1], pegs: () => spaced([[140, 265], [246, 372], [354, 479], [460, 586]].flatMap(([x, y], i) => ring(x, y, 74, 9, i * .055)).concat(row(440, 250, 60, 70, 3), row(60, 480, 62, 78, 3))) },
  { place: 2, balls: 8, spam: 12, sorts: [2, 3, 1], pegs: () => [[115, 290, 0], [300, 415, 2], [485, 290, 4], [120, 580, 3], [480, 580, 1]].flatMap(([x, y, late]) => bob(26, 1.1, late, bottle(x, y))) },
  { place: 2, balls: 8, need: { 2: 11, 5: 11 }, spam: 17, sorts: [2, 5, 3], quit: true, pegs: () => times(5, i => sway(34, .9, i % 2 * Math.PI, wave(225 + i * 104, i % 2 ? 6 : 7, 14, i % 2 ? 90 : 48, i % 2 ? 510 : 552, i))).flat() },
  { place: 2, balls: 8, points: 6500, spam: 16, sorts: [2, 3, 4], quit: true, pegs: () => [...chain([[128, 575], [92, 270], [210, 415], [300, 235], [390, 415], [508, 270], [472, 575]], 52), ...dash(156, 640, 48, 7, 14), ...ring(300, 500, 46, 5, .05), ...row(205, 520, 190, 0, 2), ...row(255, 690, 90, 0, 2)] },
  { place: 3, balls: 7, spam: 13, locks: 3, sorts: [2, 1, 4], quit: true, pegs: () => [bar(165, 445, 52, .25, "rock"), bar(435, 445, 52, .25, "rock"), ...sway(70, .8, 0, [bar(300, 315, 34, 0, "rock")]), ...row(212, 385, 58.500, 0, 4), ...row(241, 455, 59, 0, 3), ...row(212, 525, 58.500, 0, 4),
    ...row(105, 235, 0, 78, 5), ...row(495, 235, 0, 78, 5), ...row(150, 262, 300, 0, 2), ...row(160, 640, 56, 0, 6)] },
  { place: 3, balls: 6, spam: 17, sorts: [4, 1, 5], quit: true, pegs: () => [...swing(172, 170, .17, 1.1, 0, hook(172, 215)), ...swing(345, 170, .16, 1, 2, hook(345, 285)), ...swing(520, 170, .17, 1.2, 4, hook(520, 215)), ...row(70, 640, 92, 0, 6)] },
  { place: 4, balls: 6, spam: 16, masks: 5, sorts: [4, 1, 2], quit: true, pegs: () => [...bow(225, 440, 170, 118, .09, .91, 58), peg(130, 405), ...chain([[418, 402], [540, 326], [540, 554], [418, 478]], 61), ...arc(262, 445, 48, 66, .3, .7, 14),
    ...arc(420, 236, 50, 50, 0, .56, 12), ...row(476, 200, 6, -40, 2), ...row(85, 225, 72, 14, 3), ...row(120, 640, 90, 14, 3), ...row(490, 640, -90, 14, 2)] },
  { place: 5, balls: 6, boss: { hp: 4400, wide: 70, speed: .8, y: 400, every: 3, acts: ["away"] }, spam: 14, sorts: [4, 1, 5], pegs: ARENAS[0] },

  { place: 6, balls: 10, triples: 3, spam: 17, sorts: [4, 2, 1], quit: true, tight: true, pegs: () => [...at(), ...row(60, 215, 62, -14, 2), ...row(540, 215, -62, -14, 2), ...arc(60, 660, 90, 90, -.22, -.02), ...arc(540, 660, 90, 90, -.48, -.28)] },
  { place: 9, balls: 6, spam: 17, sorts: [3, 5, 2], quit: true, pegs: () => [...die(130, 280, 5), ...die(470, 280, 6), ...die(300, 410, 5), ...die(130, 560, 6), ...die(470, 560, 4), peg(300, 260, "spring"), peg(130, 420, "spring"), peg(470, 420, "spring"), peg(300, 590, "spring"), ...row(225, 680, 150, 0, 2)] },
  { place: 7, balls: 6, points: 5500, spam: 17, sorts: [3, 2, 5], quit: true, pegs: () => [...spin(300, 430, .42, ring(300, 430, 196, 14)), ...spin(300, 430, -.62, arc(300, 430, 126, 126, 0, 1, 16, 26)), ...spin(300, 430, .9, ring(300, 430, 66, 5)), peg(300, 430, "spring"),
    ...arc(55, 705, 92, 92, -.23, -.02), ...arc(545, 705, 92, 92, -.48, -.27), ...row(56, 230, 52, -32, 2), ...row(544, 230, -52, -32, 2)] },
  { place: 8, balls: 5, titles: 4, spam: 19, sorts: [3, 1, 5], quit: true, pegs: () => [[170, 62], [300, -78], [430, 94]].flatMap(([x, speed]) => roll(speed, 205, 685, row(x, 215, 0, 80, 6))).concat(row(60, 260, 0, 95, 5), row(540, 260, 0, 95, 5), [[235, 300], [365, 420], [235, 540], [365, 640]].map(([x, y]) => bar(x, y, 12))) },
  { place: 6, balls: 6, need: { 2: 8, 3: 8 }, spam: 17, sorts: [3, 2, 1], locks: 4, quit: true, pegs: () => spaced([...heart(150, 330, 5.6), ...chain([[450, 235], [530, 330], [450, 425], [370, 330], [450, 235]], 46), ...ring(300, 520, 42, 6), ...ring(228, 610, 38, 5, .1), ...ring(372, 610, 38, 5), ...row(70, 500, 0, 85, 3), ...row(530, 500, 0, 85, 3), peg(300, 240)]) },
  { place: 8, balls: 6, spam: 17, sorts: [2, 5, 3], quit: true, pegs: () => [bar(188, 292, 42, -.07, "rock"), bar(412, 292, 42, .07, "rock"), ...sway(110, .9, 0, [bar(300, 368, 34, 0, "rock")]), ...row(130, 430, 68, 0, 6), ...row(164, 505, 68, 0, 5), ...row(130, 580, 68, 0, 6), ...row(164, 655, 68, 0, 5),
    ...row(60, 330, 0, 80, 4), ...row(540, 330, 0, 80, 4), peg(300, 215), peg(258, 222), peg(342, 222)] },
  { place: 10, balls: 6, spam: 16, sorts: [1, 4, 3], quit: true, magnets: [[300, 400, 130, 1500], [110, 600, 105, 1300], [490, 600, 105, 1300]], pegs: () => [...ring(300, 400, 104, 10), ...ring(110, 600, 72, 7, .1), ...ring(490, 600, 72, 7, .1), ...ring(110, 330, 48, 6), ...ring(490, 330, 48, 6), ...row(245, 655, 110, 0, 2), ...row(220, 235, 160, 0, 2)] },
  { place: 7, balls: 9, triples: 3, spam: 18, sorts: [5, 2, 4], quit: true, tight: true, magnets: [[300, 430, 190, 1500]], pegs: () => [...spin(300, 430, .35, spaced(arms(4, 62, 230, 42, .055))), ...row(48, 215, 58, -18, 2), ...row(552, 215, -58, -18, 2), ...row(48, 690, 70, 0, 2), ...row(552, 690, -70, 0, 2)] },
  { place: 7, balls: 6, spam: 16, sorts: [5, 1, 2], quit: true, pegs: () => times(6, i => march(i % 2 ? 46 : -38, -45, 645, times(7, k => k % 3 === i % 3 ? bar(-5 + k * 98, 235 + i * 86, 20) : peg(-5 + k * 98, 235 + i * 86)))).flat() },
  { place: 10, balls: 7, spam: 16, sorts: [3, 4, 5], locks: 1, quit: true, pegs: () => times(6, i => blink(2.2, 1.3, i * .6, row(i % 2 ? 98 : 58, 240 + i * 84, 80.5, 0, i % 2 ? 6 : 7))).flat() },
  { place: 6, balls: 7, need: { 5: 8 }, spam: 17, sorts: [5, 4, 1], locks: 5, links: 2, quit: true, pegs: () => [...grave(115, 300), ...grave(300, 385), ...grave(485, 300), ...grave(115, 545), ...grave(300, 620), ...grave(485, 545), ...row(207, 270, 186, 0, 2), ...row(208, 480, 184, 0, 2), ...row(38, 420, 77, 0, 3), ...row(562, 420, -77, 0, 3), ...row(48, 655, 504, 0, 2)] },
  { place: 11, balls: 6, boss: { hp: 6000, wide: 0, speed: 0, y: 410, every: 3, acts: ["shield"] }, spam: 15, sorts: [1, 2, 3], pegs: ARENAS[1] },

  { place: 12, balls: 4, spam: 19, sorts: [4, 1, 2], quit: true, pegs: () => spaced([...chain([[60, 400], [150, 520], [330, 250]], 50), ...chain([[270, 500], [340, 585], [545, 290]], 50), ...row(70, 250, 72, 0, 3), ...row(420, 640, 62, 0, 3), ...row(100, 640, 72, 14, 4), peg(530, 480), peg(560, 560)]) },
  { place: 12, balls: 9, triples: 3, spam: 18, sorts: [1, 3, 5], dears: 5, quit: true, tight: true, pegs: () => [...spin(166, 385, .55, [...ring(166, 385, 108, 9), ...ring(166, 385, 52, 4)]), ...spin(434, 385, -.55, [...ring(434, 385, 108, 9), ...ring(434, 385, 52, 4)]), ...spin(300, 610, .8, ring(300, 610, 70, 6)), ...row(60, 590, 60, 60, 2), ...row(540, 590, -60, 60, 2), peg(300, 230), peg(300, 440)] },
  { place: 15, balls: 5, spam: 17, sorts: [1, 2, 3], dears: 2, spread: true, quit: true, pegs: () => spaced([...chain([[70, 280], [530, 280], [530, 600], [70, 600], [70, 280]], 57), ...chain([[70, 280], [300, 460], [530, 280]], 57), ...chain([[70, 600], [215, 470]], 57), ...chain([[530, 600], [385, 470]], 57), ...row(190, 675, 73, 0, 4)], 12) },
  { place: 13, balls: 6, points: 7000, spam: 17, sorts: [5, 3, 4], quit: true, fog: [[130, 300, 120], [430, 380, 140], [200, 540, 130], [470, 620, 110]], pegs: () => [...times(4, i => chain([[55, 245 + i * 125], [180, 300 + i * 125], [300, 245 + i * 125], [420, 300 + i * 125], [545, 245 + i * 125]], 58)).flat()].filter(({ y }) => y < 700) },
  { place: 14, balls: 5, spam: 17, sorts: [2, 4, 1], locks: 4, quit: true, pipes: [[[75, 395], [525, 520]], [[525, 330], [46, 575]]], pegs: () => [bar(74, 438, 50, .05, "rock"), bar(526, 438, 50, -.05, "rock"), ...ring(300, 300, 78, 8), ...row(130, 260, 0, 70, 2), ...row(470, 260, 0, 70, 2), ...ring(150, 590, 58, 6, .1), ...ring(450, 590, 58, 6, .1), ...row(255, 520, 90, 0, 2), ...row(255, 660, 90, 0, 2), peg(300, 590), peg(190, 385), peg(410, 385)] },
  { place: 13, balls: 7, spam: 15, sorts: [2, 1, 4], quit: true, pegs: () => [...sway(52, .95, 0, [bar(112, 425, 36, 0, "fire"), bar(300, 425, 36, 0, "fire"), bar(488, 425, 36, 0, "fire")]), ...wave(240, 6, 14), ...wave(330, 5, 14, 105, 495), ...wave(520, 6, 14), ...wave(605, 5, 14, 105, 495), ...wave(685, 4, 8, 150, 450)] },
  { place: 13, balls: 8, need: { 3: 9, 5: 9 }, spam: 17, sorts: [3, 5, 1], dears: 2, quit: true, pegs: () => [...spin(300, 420, .5, times(3, i => { const w = i / 3 * TURN; return { ...bar(300 + Math.cos(w) * 132, 420 + Math.sin(w) * 132, 50, 0, "fire"), turn: w + TURN / 4 }; })), ...ring(300, 420, 70, 7), ...ring(300, 420, 24, 1), ...ring(300, 420, 212, 14, .03)] },
  { place: 14, balls: 6, titles: 5, spam: 20, sorts: [3, 4, 5, 1], spread: true, quit: true, pegs: () => [...sway(46, .9, 0, popup(165, 270)), ...sway(46, 1.1, 2, popup(435, 310)), ...sway(50, 1, 4, popup(165, 480)), ...sway(46, .8, 1, popup(435, 525)), ...row(165, 672, 90, 0, 4)] },
  { place: 15, balls: 6, need: { 3: 6, 1: 5 }, spam: 17, sorts: [3, 1, 5], dears: 4, quit: true, pegs: () => [...pulse(140, 310, .12, 1.4, 0, cookie(140, 310)), ...pulse(445, 330, .12, 1.4, 2, cookie(445, 330)), ...pulse(290, 555, .12, 1.4, 4, cookie(290, 555)), peg(295, 250, "spring"), peg(70, 520, "spring"), peg(525, 540, "spring"), ...row(60, 620, 58, 48, 2), ...row(540, 640, -58, 38, 2), ...row(290, 390, 0, 44, 2), peg(232, 212), peg(352, 212), peg(545, 440), peg(45, 425), peg(200, 690), peg(385, 690)] },
  { place: 15, balls: 7, spam: 20, sorts: [4, 2, 5], locks: 4, masks: 3, quit: true, pegs: () => [bar(262, 520, 110, .268, "rock"), bar(338, 520, 110, .232, "rock"), ...spin(300, 330, .7, [...row(362, 330, 38, 0, 4), ...row(238, 330, -38, 0, 4)]), ...ring(300, 330, 30, 1).map(one => ({ ...one, x: 300 })),
    ...bob(18, 1.2, 0, wave(560, 3, 10, 50, 180)), ...bob(18, 1.2, 2, wave(560, 3, 10, 420, 550)), ...bob(18, 1.2, 1, wave(645, 3, 10, 70, 200)), ...bob(18, 1.2, 3, wave(645, 3, 10, 400, 530)), ...row(300, 480, 0, 62, 3), ...row(48, 230, 0, 80, 3), ...row(552, 230, 0, 80, 3)] },
  { place: 15, balls: 7, titles: 5, spam: 19, sorts: [5, 3, 2], locks: 4, dears: 3, masks: 2, quit: true, pegs: () => [...[[0, .19], [.31, .5], [.56, .69], [.81, .94]].flatMap(([a, b]) => arc(300, 230, 195, 42, a, b, 15, 6)), ...row(100, 318, 0, 66, 5), ...row(500, 318, 0, 66, 5), ...bow(300, 622, 190, 60, .06, .44, 64),
    ...ring(215, 395, 44, 5, .15), ...ring(385, 395, 44, 5, .15), ...arc(300, 500, 92, 46, .04, .46, 15), peg(245, 568), peg(355, 568)] },
  { place: 16, balls: 8, boss: { hp: 5700, wide: 70, speed: 1.2, y: 390, every: 3, acts: ["chain", "shield", "away"] }, spam: 16, sorts: [4, 3, 2, 1], pegs: ARENAS[2] },
];
/** Endlos: diese Bretter im Wechsel, von Runde zu Runde mehr Spam, mehr Ketten, mehr Tempo, weniger Klopse. Vorn stehen die, auf denen es am meisten knallt. */
const LOOP = [25, 14, 15, 13, 10, 22, 16, 27, 9, 26, 34, 19, 31, 20, 30, 33, 21, 17, 32, 29, 11, 28, 18, 35];

/** Welche Betreffzeile ab Brett WISH gesucht wird, eine Nummer aus CLASSICS. Jede kommt dran, die schwerste zuletzt */
const WISHES = [13, 16, 14, 11, 10, 16, 17, 12, 15, 12, 17, 13, 14, 11, 18, 10, 12, 16, 15, 11, 18, 13, 10, 15, 19, 14, 14, 17, 16];

/** Alles, was über Brett k feststeht. wish: die gesuchte Betreffzeile, eine Nummer aus CLASSICS */
export function plan(k) {
  const known = Object.keys(SINCE).filter(name => SINCE[name] <= k), names = Object.keys(SINCE);
  const spell = known.length ? SINCE[names[known.length - 1]] === k ? names[known.length - 1] : known[k % known.length] : "";
  if (k <= LAST) return { k, pace: 1, spell, wish: WISHES[k - WISH] ?? -1, ...BOARDS[k - 1] };
  const round = k - LAST - 1, base = LOOP[round % LOOP.length], one = BOARDS[base - 1], more = Math.floor(round / 3), { need, triples, titles, points } = one;
  const room = spaced(one.pegs(), 1).filter(peg => !peg.half && peg.kind === "mail").length - 3, dears = Math.min(6, (one.dears || 0) + more), spam = Math.min(one.spam + Math.min(8, more), room - Math.min(4, dears));   // zwei Zauberstifte und der rote Knopf brauchen auch Platz
  return { k, spell, wish: WISHES[base - WISH], ...one, pace: 1 + round * .025, balls: Math.max(4, one.balls + 1 - Math.floor(round / 4)), spam, locks: Math.min(12, (one.locks || 0) + more), dears: Math.min(dears, room - spam),
    ...need && { need: Object.fromEntries(Object.entries(need).map(([sort, n]) => [sort, n + Math.min(4, Math.floor(more / 2))])) }, ...triples && { triples: triples + Math.min(3, Math.floor(round / 5)) }, ...titles && { titles: titles + Math.min(2, Math.floor(round / 6)) }, ...points && { points: Math.round(points * (1 + round * .05)) } };
}
/** Geht es auf dem Brett um etwas anderes als „aller Spam“? Dann kommt nach jedem Klops welcher nach */
export const special = ({ need, triples, titles, points, boss }) => Boolean(need || triples || titles || points || boss);
/** Was die Kantine am Brett ändert */
function lighter(one, { ball = 0, pick = 0, kids = 0 }) {
  const { need, triples, titles, points, boss, locks = 0, masks = 0 } = one, half = n => Math.floor(n / 2 ** pick);
  return { ...one, balls: one.balls + ball, locks: half(locks), masks: half(masks), ...need && { need: Object.fromEntries(Object.entries(need).map(([sort, n]) => [sort, Math.max(2, n - kids)])) }, ...triples && { triples: Math.max(2, triples - kids) }, ...titles && { titles: Math.max(2, titles - kids) },
    ...points && { points: Math.round(points * .88 ** kids) }, ...boss && { boss: { ...boss, hp: Math.round(boss.hp * .88 ** kids) } }, ...!special(one) && { spam: Math.max(5, one.spam - 2 * kids) } };
}
/** Ab wie vielen Kalorien es zwei und drei Sterne gibt, ausgemessen mit mittelguten Testspielern: Von zehn Siegen bringen drei bis vier einen Stern und drei alle drei */
const BARS = [[5000, 6500], [4500, 6000], [11500, 13000], [4000, 5500], [4500, 6000], [4500, 6000], [11500, 15000], [11500, 14000], [6000, 8500], [6500, 9500], [7500, 9000], [7500, 9500],
  [12000, 13500], [7500, 10500], [10000, 13000], [9000, 11500], [9000, 11500], [9000, 12000], [7000, 10000], [12500, 14000], [7000, 9500], [7500, 11500], [6000, 8500], [9500, 11500],
  [10000, 12500], [12500, 14500], [10000, 15000], [11000, 14000], [8500, 13000], [7500, 10000], [9000, 11500], [10000, 13500], [7500, 10000], [9000, 12500], [11500, 15000], [8500, 10500]];
export const bars = k => BARS[k - 1] || [6000, 11000];   // übrige Klopse sind schon dabei, siehe REST

export class Board {
  /** help: 0 bis 4, wie oft es hier schon schiefging. extra: so viele Klopse mehr. sides: wie oft welche Beilage auf dem Teller liegt, siehe canteen.js. change: andere Vorgaben als in plan(), nur zum Prüfen */
  constructor(k, { seed = 1, help = 0, extra = 0, sides = {}, change = {} } = {}) {
    this.random = dice(seed);
    this.plan = lighter({ ...plan(k), ...change }, sides);
    const { spam, sorts, need, tight, boss, points, locks = 0, links = 1, masks = 0, dears = 0, spell } = this.plan;
    Object.assign(this, { k, help, time: 0, balls: this.plan.balls + help + extra, fed: 0, score: 0, flying: [], state: "aim", events: [], fever: false, waiting: null, auto: null, again: 0, low: false, guide: 0, shot: null, shots: 0, missed: 0, burnt: 0, best: 0, wished: false, triples: 0, titles: new Set(), eaten: {}, boss: null, rest: 0 });
    this.burps = k < BURP ? 0 : Math.min(FULL, 1 + (sides.onion || 0));
    this.goal = points ? Math.round(points * (1 - help * .08)) : 0;
    if (boss) this.boss = { x: WIDE / 2, y: boss.y, vx: 0, vy: 0, half: 0, turn: 0, hp: Math.round(boss.hp * (1 - help * .06)), full: Math.round(boss.hp * (1 - help * .06)), away: false, risen: false, sore: -9, acts: 0 };
    this.pegs = spaced(this.plan.pegs(), 1).map((one, id) => ({ ...one, id, hit: false, gone: false, off: false, vx: 0, vy: 0, lock: 0, mask: false, when: -9 }));
    this.move(0);
    // Gleiches liegt in Grüppchen beieinander, damit sich ein Dreier planen lässt
    const free = this.mixed(this.pegs.filter(one => !one.half && one.kind === "mail")), near = (from, list) => list.reduce((a, b) => Math.hypot(b.x - from.x, b.y - from.y) < Math.hypot(a.x - from.x, a.y - from.y) ? b : a);
    const quota = need ? this.shares() : sorts.map((_, i) => Math.floor((spam + i) / sorts.length));
    const chosen = tight ? free : free.splice(0, spam);
    quota.forEach((many, i) => {
      const nest = chosen[0];
      for (let n = 0; n < many && chosen.length; n++) { const one = near(nest, chosen); chosen.splice(chosen.indexOf(one), 1); this.spoil(one, sorts[i]); }
    });
    const bad = this.mixed(this.pegs.filter(one => one.kind === "spam"));
    bad.splice(0, locks).forEach(one => { one.lock = links; });
    bad.splice(0, masks).forEach(one => { one.mask = true; });
    if (spell) [...free].sort((a, b) => (b.y > 280) - (a.y > 280)).slice(0, k > 12 && !boss && special(this.plan) ? 1 : 2).forEach(one => { one.kind = "spell"; });
    free.filter(one => one.kind === "mail").slice(0, dears).forEach(one => { one.kind = "dear"; });
    this.hide();
  }
  /** Sind Sorten bestellt, bekommen sie die meisten Plätze. Von den anderen liegt aber so viel da, dass auch die gesuchte Betreffzeile zu treffen ist */
  shares() {
    const { spam, sorts, need, wish } = this.plan, other = sorts.filter(sort => !need[sort]);
    let asked = Object.values(need).reduce((sum, n) => sum + n + 1, 0);
    const few = Object.fromEntries(other.map((sort, i) => [sort, Math.max(2, CLASSICS[wish]?.[sort] || 0, Math.floor((spam - asked + i) / other.length))]));
    let rest = spam - Object.values(few).reduce((a, b) => a + b, 0);
    return sorts.map(sort => {
      if (few[sort]) return few[sort];
      const n = Math.round((need[sort] + 1) / asked * rest);
      asked -= need[sort] + 1;
      rest -= n;
      return n;
    });
  }
  spoil(one, sort) { Object.assign(one, { kind: "spam", sort, hit: false, gone: false, lock: 0, mask: false, when: -9 }); }
  mixed(list) { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const k = Math.floor(this.random() * (i + 1)); [out[i], out[k]] = [out[k], out[i]]; } return out; }
  hide() {   // Der Knopf zum Abbestellen ist nach jedem Klops woanders
    for (const one of this.pegs) if (one.kind === "quit") one.kind = "mail";
    const free = this.plan.quit ? this.pegs.filter(one => one.kind === "mail" && !one.gone && !one.half) : [];
    if (free.length) free[Math.floor(this.random() * free.length)].kind = "quit";
  }
  /** Was noch fehlt, Ziel für Ziel. Alles 0: geschafft */
  get left() {
    const { need, triples, titles, points } = this.plan;
    if (this.boss) return [this.boss.hp];
    if (need) return Object.entries(need).map(([sort, n]) => Math.max(0, n - (this.eaten[sort] || 0)));
    if (triples) return [Math.max(0, triples - this.triples)];
    if (titles) return [Math.max(0, titles - this.titles.size)];
    if (points) return [Math.max(0, this.goal - this.score - (this.shot && this.state === "fly" ? this.shot.sum * this.shot.hits.length : 0))];
    return [Math.max(0, this.pegs.reduce((n, one) => n + (one.kind === "spam" && !one.hit && !one.gone), 0) - YIELD)];
  }
  /** Wie viel das von allem ist, 0 bis 1 */
  get share() {
    const { need, triples, titles, points, spam } = this.plan, sum = list => list.reduce((a, b) => a + b, 0);
    return sum(this.left) / (this.boss ? this.boss.full : need ? sum(Object.values(need)) : triples || titles || (points ? this.goal : spam - YIELD));
  }
  get gain() { const { share } = this; return GAINS.find(([part]) => share <= part)?.[1] || 1; }
  /** Übrige Klopse, die zählen: Was es als Trost nach Niederlagen dazugab, gehört nicht dazu */
  get spare() { return Math.max(0, Math.min(9, this.balls - this.help)); }
  get stars() { const [two, three] = bars(this.k); return this.state !== "won" ? 0 : this.score >= three ? 3 : this.score >= two ? 2 : 1; }
  get wide() { return TIN + this.help * 5; }
  tin(time = this.time) { return WIDE / 2 + Math.sin(time * .95) * (WIDE / 2 - this.wide - 8); }
  move(dt) {
    this.time += dt;
    const time = this.time * this.plan.pace, { boss } = this;
    for (const one of this.pegs) {
      if (one.gone) continue;
      if (one.blink) { const [on, off, late] = one.blink; one.off = !one.hit && mod(time + late, on + off) > on; }
      if (one.way) this.put(one, one.way(time, boss), dt);
    }
    if (boss) this.put(boss, [WIDE / 2 + Math.sin(time * this.plan.boss.speed) * this.plan.boss.wide, boss.y, 0], dt);
  }
  put(one, [x, y, turn], dt) {
    const dx = x - one.x, dy = y - one.y, jump = Math.abs(dx) + Math.abs(dy) > 40;   // am Ende des Fließbands geht es vorn wieder los
    one.vx = dt && !jump ? dx / dt : 0;
    one.vy = dt && !jump ? dy / dt : 0;
    Object.assign(one, { x, y, turn });
  }

  /** Mit welchem Winkel (0 ist senkrecht nach unten) der Klops durch diesen Punkt fliegt */
  aim(x, y) {
    const side = Math.sign(x - MOUTH.x) || 1, far = Math.abs(x - MOUTH.x), deep = Math.max(20, y - MOUTH.y);
    let low = 0, high = FAR;
    for (let i = 0; i < 30; i++) {
      const w = (low + high) / 2, down = SPEED * Math.cos(w), t = (Math.sqrt(down * down + 2 * FALL * deep) - down) / FALL;
      if (SPEED * Math.sin(w) * t < far) low = w; else high = w;
    }
    return side * low;
  }
  /** So lange ist der Klops schon unterwegs. Wen MOVE nach oben hebt, der fängt von vorn an */
  get aloft() { return this.shot ? this.shot.time - this.shot.since : 0; }
  ball(x, y, vx, vy) { return { x, y, vx, vy, turn: 0, rest: 0, at: [x, y], burn: 0, calm: 0 }; }
  start(angle) { const s = Math.sin(angle), c = Math.cos(angle); return this.ball(MOUTH.x + s * 26, MOUTH.y + c * 26, s * SPEED, c * SPEED); }
  /** Dasselbe Brett noch einmal, zum Vorausrechnen */
  twin(more = {}) { return Object.assign(Object.create(Board.prototype), this, { pegs: this.pegs.filter(one => !one.gone).map(one => ({ ...one })), boss: this.boss && { ...this.boss }, eaten: { ...this.eaten }, titles: new Set(this.titles), events: [], shot: null, flying: [] }, more); }
  /** Die Flugbahn als Punkte, bis zum ersten Aufprall, mit SEARCH bis nach dem zweiten */
  path(angle, bounces = this.guide ? 2 : this.help > 1 ? 1 : 0, long = this.guide ? 2.4 : this.help ? 1.6 : 1.1) {
    const ball = this.start(angle), out = [[ball.x, ball.y]], twin = this.twin({ flying: [ball], dry: true });   // out.peg: der erste getroffene Stift, out.hop: Ort und Richtung danach, out.tin: wo die Fangdose ist, wenn er ohne Aufprall unten ankommt
    for (let i = 1; i < long / DT; i++) {
      const before = twin.events.length;
      twin.move(DT);
      twin.fly(ball, DT);
      const said = twin.events.slice(before), touch = said.find(one => one.kind === "touch");
      if (touch && !out.peg) { const fast = Math.hypot(ball.vx, ball.vy) || 1; out.peg = touch.peg; out.hop = [ball.x, ball.y, ball.vx / fast, ball.vy / fast]; }
      if (ball.y > HIGH - 34 && !out.peg) out.tin = twin.tin();
      if (i % 9 === 0) out.push([ball.x, ball.y]);
      if (said.length && bounces-- <= 0 || ball.y > HIGH - 34) { out.push([ball.x, ball.y]); break; }
    }
    return out;
  }
  fire(angle) {
    if (this.state !== "aim" || this.balls < 1) return false;
    this.balls--;
    this.shots++;
    this.state = "fly";
    this.shot = { hits: [], sorts: {}, triples: 0, sum: 0, spam: 0, long: 0, done: false, caught: 0, pull: 0, time: 0, since: 0, touched: false, clanked: false, power: -1, blasts: [], blasting: false };
    if (this.guide) this.guide--;
    this.flying = [this.start(Math.max(-FAR, Math.min(FAR, angle)))];
    return true;
  }
  /** Pustet jeden Klops in der Luft hoch, ein wenig zur Seite von x. -> ob etwas da war */
  burp(x) {
    const { flying } = this;
    if (this.state !== "fly" || this.waiting || this.fever || !this.burps || !flying.length) return false;
    this.burps--;
    for (const ball of flying) { ball.vy = Math.min(ball.vy, 0) * .5 - GUST; ball.vx = ball.vx * .6 + Math.sign(x - ball.x) * SIDE; ball.rest = 0; ball.at = [ball.x, ball.y]; }
    this.tell("burp", { balls: flying.map(({ x: left, y }) => [left, y]) });
    return true;
  }
  tell(kind, more = {}) { this.events.push({ kind, ...more }); }

  /** Rechnet weiter -> was dabei passiert ist */
  step(seconds) {
    this.events = [];
    this.rest += seconds;
    while (this.rest >= DT && !this.waiting) {
      this.rest -= DT;
      this.move(DT);
      if (this.state !== "fly") continue;
      this.shot.time += DT;
      for (const ball of [...this.flying]) this.fly(ball, DT);
      this.flying = this.flying.filter(ball => !ball.gone);
      if (!this.flying.length && !this.waiting) this.landed();
    }
    if (this.waiting) this.rest = 0;
    return this.events;
  }
  pull(ball, x, y, reach, strong, dt) { const dx = x - ball.x, dy = y - ball.y, far = Math.hypot(dx, dy); if (far < reach && far > 14) { const by = strong * (1 - far / reach) / far * dt; ball.vx += dx * by; ball.vy += dy * by; } }
  fly(ball, dt) {
    const { shot, plan: { magnets = [], pipes = [] } } = this, late = this.aloft > 8;
    ball.vy += FALL * dt;
    if (!late) for (const [x, y, reach, strong] of magnets) this.pull(ball, x, y, reach, strong, dt);
    if (shot?.pull) {   // FETCH: Spam zieht an
      let near = null, best = 150;
      for (const one of this.pegs) if (one.kind === "spam" && !one.hit && !one.gone) { const far = Math.hypot(one.x - ball.x, one.y - ball.y); if (far < best) [near, best] = [one, far]; }
      if (near) { ball.vx += (near.x - ball.x) / best * 1500 * shot.pull * dt; ball.vy += (near.y - ball.y) / best * 1500 * shot.pull * dt; }
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.turn += ball.vx * dt / 14;
    ball.calm -= dt;
    for (const pair of pipes) for (const [i, [x, y]] of pair.entries()) if (ball.calm <= 0 && Math.hypot(ball.x - x, ball.y - y) < 21) {   // Strudel: hier hinein, dort hinaus
      const [to, down] = pair[1 - i];
      Object.assign(ball, { x: to, y: down, calm: .7, vx: ball.vx * .6 + (to < WIDE / 2 ? 90 : -90) });
      if (!this.dry) this.tell("pipe", { from: [x, y], to: [to, down] });
    }
    if (ball.x < BALL && ball.vx < 0 || ball.x > WIDE - BALL && ball.vx > 0) { ball.vx *= -BOUNCE; ball.x = inside(ball.x); this.tell("wall", { x: ball.x, y: ball.y }); }
    if (ball.y < BALL && ball.vy < 0) { ball.vy *= -BOUNCE; ball.y = BALL; }
    for (const one of this.pegs) if (!one.gone && !one.off && Math.abs(one.x - ball.x) < 45 + one.half && Math.abs(one.y - ball.y) < 45 + one.half) this.bump(ball, one);
    ball.x = inside(ball.x);   // auch ein Stift schiebt ihn nicht durch die Wand
    if (this.boss && !this.boss.away && this.boss.hp && this.bump(ball, this.boss, BODY)) this.strike(ball);
    if (ball.y > HIGH - 78) this.floor(ball);
    if (!this.dry) this.loosen(ball, dt);
  }
  /** Liegt er irgendwo fest, geben die getroffenen Stifte um ihn herum nach. Und kein Klops bleibt ewig oben */
  loosen(ball, dt) {
    ball.rest += dt;
    if (ball.rest <= .6) return;
    const { aloft } = this, free = list => { for (const one of list) { one.gone = true; this.tell("loose", { peg: one }); } };
    if (Math.hypot(ball.x - ball.at[0], ball.y - ball.at[1]) < 30) {
      const near = this.pegs.filter(one => one.hit && !one.gone && Math.hypot(one.x - ball.x, one.y - ball.y) < 60);
      free(near);
      if (!near.length) { ball.vx += (this.random() - .5) * (300 + aloft * 60); ball.vy -= aloft * 25; }
    }
    if (aloft > 8) free(this.pegs.filter(one => one.hit && !one.gone));
    if (aloft > 14 && !ball.gone) { ball.gone = true; this.tell("out", { x: ball.x, y: ball.y, air: true }); }
    ball.rest = 0;
    ball.at = [ball.x, ball.y];
  }
  /** Prallt der Klops an einem Stift ab? Ein Würstchen ist eine Strecke mit Bauch */
  bump(ball, one, wide = one.half ? THICK : PEG) {
    const c = Math.cos(one.turn), s = Math.sin(one.turn), along = Math.max(-one.half, Math.min(one.half, (ball.x - one.x) * c + (ball.y - one.y) * s));
    let nx = ball.x - one.x - c * along, ny = ball.y - one.y - s * along;
    const far = Math.hypot(nx, ny) || .001, reach = BALL + wide;
    if (far >= reach) return false;
    nx /= far; ny /= far;
    ball.x += nx * (reach - far);
    ball.y += ny * (reach - far);
    const into = (ball.vx - one.vx) * nx + (ball.vy - one.vy) * ny, spring = one.kind === "spring" && this.aloft <= 8;
    if (into < 0) { const by = spring ? Math.max(1 + BOUNCE, 1 + 560 / -into) : 1 + BOUNCE; ball.vx -= by * into * nx; ball.vy -= by * into * ny; }
    if (one.kind) this.hit(one, ball);
    return true;
  }
  /** Der Endgegner bekommt etwas ab: umso mehr, je mehr Spam dieser Klops schon gesammelt hat */
  strike(ball) {
    if (this.dry) return this.tell("touch", { peg: this.boss });
    if (this.time - this.boss.sore < .15) return undefined;
    this.shot.touched = this.shot.done = true;
    this.boss.sore = this.time;
    const much = 200 + this.shot.spam * 120;
    this.tell("hurt", { much, x: ball.x, y: ball.y });
    return this.earn(much);
  }
  /** Kalorien gutschreiben. Dem Endgegner tut jede davon weh */
  earn(much) {
    const { boss } = this;
    this.score += much;
    if (!boss?.hp) return;
    boss.hp = Math.max(0, boss.hp - much);
    if (boss.hp) return;
    const { waiting } = this;
    this.waiting = { boss: true };
    if (waiting) this.effect(waiting.one, waiting.spell, this.shot.power = 1);   // im selben Augenblick ein Zauber: wirkt normal, gefragt wird nur nach dem letzten Schlag
    this.tell("down");
    if (this.auto !== null) this.beaten(this.auto);
  }
  /** Der letzte Schlag. strength 0: steht noch einmal auf, aber nur einmal je Runde */
  beaten(strength) {
    this.waiting = null;
    if (strength || this.boss.risen) { this.finished(null); return; }
    this.boss.risen = true;
    this.boss.hp = Math.round(this.boss.full * .05);
    this.balls = Math.max(1, this.balls);
    this.tell("up");
  }
  finished(peg) {
    if (this.fever) return;
    this.fever = true;
    this.tell("fever", { peg });
    if (!special(this.plan)) for (const one of this.pegs) if (one.kind === "spam" && !one.hit && !one.gone) { this.score += RANSOM; this.tell("ransom", { peg: one, worth: RANSOM }); }
    if (!this.flying.length) { this.score += SLOTS[2]; this.tell("slot", { slot: 2, worth: SLOTS[2] }); }   // erst bei der Abrechnung geschafft: Es fällt nichts mehr in die Dosen, dann gibt es die beste so
  }
  hit(one, ball) {
    const { kind } = one;
    if (this.dry) return this.tell("touch", { peg: one });
    const first = Boolean(ball) && !this.shot.touched;   // Für das, was als Erstes getroffen wird, kann der Schütze etwas
    if (first) this.shot.touched = true;
    if (kind === "rock" || kind === "spring") return this.time - one.when > .05 ? (one.when = this.time, this.tell(kind, { x: ball.x, y: ball.y, peg: one })) : undefined;
    if (kind === "fire") {   // direkt hineingeschossen verkohlt er, abgeprallt wird er nur heiß
      if (this.time - one.when < .3) return undefined;
      one.when = this.time;
      ball.burn = 1;
      ball.gone = first && !this.fever;
      this.shot.done ||= ball.gone; this.burnt += ball.gone;
      return this.tell(ball.gone ? "burnt" : "singed", { x: ball.x, y: ball.y });
    }
    if (one.hit || one.lock && this.time - one.when < .15) return undefined;
    const { shot, gain } = this;
    if (first && kind === "spam" && !one.mask) { this.earn(FIRST); this.tell("bull", { peg: one }); }
    if (one.lock) { one.lock--; one.when = this.time; shot.done = shot.clanked = true; this.earn(WORTH.spam * gain); return this.tell("clank", { peg: one, left: one.lock }); }
    one.hit = true;
    one.mask = false;
    shot.hits.push(one);
    shot.sum += WORTH[kind] * gain;
    this.tell("hit", { peg: one, many: shot.hits.length, worth: WORTH[kind] * gain });
    for (const other of this.pegs) if (other.mask && Math.hypot(other.x - one.x, other.y - one.y) < 95) { other.mask = false; this.tell("unmask", { peg: other }); }
    if (kind === "dear") { const lost = first ? Math.min(1, this.balls) : 0; this.balls -= lost; this.tell("alarm", { peg: one, lost }); }   // Abpraller verzeiht sie
    if (kind === "spam") {
      const same = shot.sorts[one.sort] = (shot.sorts[one.sort] || 0) + 1;
      this.eaten[one.sort] = (this.eaten[one.sort] || 0) + 1;
      shot.spam++;
      if (same % 3 === 0) {
        shot.triples++; this.triples++;
        if (this.k >= BURP && shot.triples < 2) this.burps = Math.min(FULL, this.burps + 1);
        this.earn(150 * gain);
        this.tell("triple", { peg: one, worth: 150 * gain, triples: shot.triples });
        shot.blasts.push(one);
      }
      if (ball?.last && Math.hypot(one.x - ball.last[0], one.y - ball.last[1]) > 260) { shot.long++; this.earn(200 * gain); this.tell("long", { peg: one, worth: 200 * gain }); }
    }
    if (this.gain > gain && !this.fever) this.tell("gain", { gain: this.gain });
    if (!this.boss && !this.left.some(Boolean)) this.finished(one);
    if (ball) ball.last = kind === "spam" ? [one.x, one.y] : null;
    if (kind === "spell") this.cast(one, ball);
    // Drei Gleiche mit einem Klops: Der dritte platzt und reißt mit, was um ihn herum liegt. Das kann den nächsten Dreier geben.
    while (!shot.blasting && shot.blasts.length) { const from = shot.blasts.shift(); shot.blasting = true; this.burst(from, BLAST); shot.blasting = false; }
    return undefined;
  }
  burst(from, reach) { for (const other of this.pegs) if (!other.gone && !other.hit && ["spam", "mail", "quit"].includes(other.kind) && Math.hypot(other.x - from.x, other.y - from.y) < reach) { other.lock = 0; this.hit(other, null); } }
  /** Der Klops bleibt in der Luft stehen, bis das Minispiel vorbei ist. Je Schuss gibt es nur eins, der nächste Zauber wirkt gleich stark. auto: immer ohne */
  cast(one, ball) {
    const { spell } = this.plan;
    this.tell("spell", { peg: one, spell });
    const known = this.fever ? 1 : this.auto ?? (this.shot.power < 0 ? this.waiting ? 1 : null : this.shot.power);
    if (known === null) this.waiting = { one, ball, spell }; else this.effect(one, spell, known);
  }
  /** strength: 0 schwach, 1 normal, 2 stark */
  release(strength) {
    const { one, spell } = this.waiting;
    this.waiting = null;
    this.shot.power = strength;
    this.effect(one, spell, strength);
  }
  effect(one, spell, strength) {
    const { shot } = this;
    this.tell("cast", { peg: one, spell, strength });
    if (spell === "EXPUNGE") this.burst(one, [64, 92, 135][strength]);
    if (spell === "COPY") for (let i = 0; i <= strength; i++) this.flying.push(this.ball(one.x, one.y - 24, (i - strength / 2) * 190 + (this.random() - .5) * 60, -300 - i * 40));
    if (spell === "SEARCH") { this.guide += [2, 3, 5][strength]; for (const other of this.pegs) if (other.mask) { other.mask = false; this.tell("unmask", { peg: other }); } }
    if (spell === "MOVE") { this.again += Math.max(1, strength); this.low = !strength; }   // schwach: nur halb hoch
    if (spell === "FETCH") shot.pull += [.6, 1, 1.7][strength];
  }
  floor(ball) {
    if (this.fever) {   // fünf Dosen, dazwischen Stege
      for (let i = 1; i < 5; i++) this.bump(ball, { x: i * WIDE / 5, y: HIGH - 30, half: 34, turn: Math.PI / 2, vx: 0, vy: 0 }, 5);
      if (ball.y > HIGH + 12) { const slot = Math.max(0, Math.min(4, Math.floor(ball.x / WIDE * 5))); ball.gone = true; this.score += SLOTS[slot]; this.tell("slot", { slot, worth: SLOTS[slot] }); }
      return;
    }
    const x = this.tin(), vx = (this.tin(this.time + .01) - x) / .01, { wide } = this;
    for (const side of [-1, 1]) if (this.bump(ball, { x: x + side * wide, y: HIGH - 34, half: 0, turn: 0, vx, vy: 0 }, 6)) this.tell("rim", { x: ball.x, y: ball.y });
    if (this.dry) return;
    if (ball.y > HIGH - 30 && Math.abs(ball.x - x) < wide && ball.vy > 0) { ball.gone = true; this.shot.caught++; this.balls++; this.tell("caught", { x }); return; }
    if (ball.y > HIGH + 14) {
      if (this.again) {
        const y = this.low ? HIGH * .55 : BALL + 2;
        this.again--;
        this.low = false;
        this.shot.since = this.shot.time;
        Object.assign(ball, { y, vy: 60, vx: ball.vx * .4, at: [ball.x, y], calm: .7 });
        this.tell("again", { x: ball.x, y });
        return;
      }
      ball.gone = true;
      this.tell("out", { x: ball.x });
    }
  }
  /** Alle Klopse sind unten: abrechnen */
  landed() {
    const { shot, plan: { wish } } = this, many = shot.hits.length, worth = shot.sum * many, bonus = Math.max(0, shot.spam - 2) * MORE;
    const wished = wish >= 0 && !this.wished && fits(CLASSICS[wish], shot.sorts), found = wished ? wish : classic(shot.sorts, this.plan.titles && this.titles), again = this.titles.has(found);
    this.state = "count";
    this.best = Math.max(this.best, shot.spam);
    this.wished ||= wished;
    if (found >= 0) this.titles.add(found);
    this.earn(worth + bonus);
    if (!this.boss && !this.left.some(Boolean)) this.finished(null);
    const miss = !many && !shot.caught && !shot.done, back = miss && !this.missed++, extra = EXTRA.filter(least => shot.spam >= least).length + wished;   // Der erste Fehlschuss kommt zurück an den Absender, weitere nie
    this.balls += extra + back;
    this.tell("landed", { worth, bonus, many, spam: shot.spam, extra, back, caught: shot.caught, found, wished, again });
  }
  /** Räumt die getroffenen Stifte weg. Danach geht es weiter, oder das Brett ist aus */
  clear() {
    const { shot, plan: { spread, boss, spam } } = this;
    this.events = [];
    for (const one of shot.hits) one.gone = true;
    if (this.fever) { this.score += this.spare * REST; this.state = "won"; return this.state; }
    this.state = this.balls ? "aim" : "lost";
    const bad = () => this.pegs.filter(one => one.kind === "spam" && !one.gone).length;
    if (special(this.plan)) {   // hier kommt neuer Spam nach, sonst fehlte am Ende das Futter
      const empty = this.mixed(this.pegs.filter(one => one.gone && !one.half && one.kind !== "spell")), low = Math.floor(spam * .55);
      while (bad() < low && empty.length) { const one = empty.pop(); this.spoil(one, this.wanted()); this.tell("born", { peg: one }); }
    }
    if (spread && !shot.spam && !shot.clanked && this.state === "aim") {   // Kein Spam erwischt? Dann leitet sich einer weiter
      const [one] = this.mixed(this.pegs.filter(peg => !peg.gone && !peg.half && peg.kind === "mail"));
      if (one) { this.spoil(one, this.wanted()); this.tell("spread", { peg: one }); }
    }
    if (boss) this.answer();
    this.hide();
    return this.state;
  }
  wanted() {
    const { need, sorts, wish } = this.plan, there = sort => this.pegs.reduce((n, one) => n + (one.kind === "spam" && !one.gone && one.sort === sort), 0), lack = need && !this.wished && this.random() < .3 ? sorts.filter(sort => there(sort) < (CLASSICS[wish]?.[sort] || 0)) : [];
    const open = lack.length ? lack : need ? sorts.filter(sort => need[sort] > (this.eaten[sort] || 0)) : sorts;
    return open[Math.floor(this.random() * open.length)] || sorts[0];
  }
  /** Alle paar Schüsse wehrt sich der Endgegner: kurz nicht da, ein Ring aus Beipackzetteln oder ein Stapel Kettenbriefe */
  answer() {
    const { boss, plan: { boss: { every, acts } } } = this;
    boss.away = false;
    if (this.shots % every || this.state !== "aim") return;
    const what = acts[boss.acts++ % acts.length];
    if (what === "away") boss.away = true;
    if (what === "chain") this.mixed(this.pegs.filter(one => one.kind === "spam" && !one.gone && !one.lock)).slice(0, 6).forEach(one => { one.lock = 1; one.when = -9; });
    if (what === "shield") {
      this.pegs = this.pegs.filter(one => !one.page || !one.gone);
      const have = new Set(this.pegs.filter(one => one.page).map(one => one.page));
      for (let i = 1; i <= 8; i++) if (!have.has(i)) this.pegs.push({ ...bar(0, 0, 17), id: 900 + this.shots * 10 + i, page: i, hit: false, gone: false, off: false, vx: 0, vy: 0, lock: 0, mask: false, when: -9,
        way: (time, at) => { const w = i / 8 * TURN + time * .5; return [at.x + Math.cos(w) * 98, at.y + Math.sin(w) * 98, w + TURN / 4]; } });
      this.move(0);
    }
    this.tell("act", { what });
  }
  /** Der echte Filter hat mitten in der Runde n Spammails gefressen: je Mail ein Klops, höchstens FED je Runde -> wie viele davon gebraucht wurden */
  feed(n) {
    const took = this.fever || ["won", "lost"].includes(this.state) ? 0 : Math.max(0, Math.min(Math.floor(n) || 0, FED - this.fed));
    this.fed += took;
    this.balls += took;
    return took;
  }
  /** Aus dem Vorrat geht es weiter */
  more(balls) { this.balls += balls; this.state = "aim"; }
}

// --- Klassiker: Bestimmte Mischungen ergeben eine Betreffzeile, die jeder schon einmal bekommen hat. Die Titel stehen in cannon-view.js ---

/** needs: so viele von jeder Sorte braucht ein einziger Klops (1 Pille, 2 Prinz, 3 Jeton, 4 Phisch, 5 Paket). Der längste passende Eintrag gewinnt */
export const CLASSICS = [{ 2: 1, 5: 1 }, { 1: 1, 5: 1 }, { 2: 1, 3: 1 }, { 1: 1, 4: 1 }, { 2: 1, 4: 1 }, { 3: 1, 5: 1 }, { 1: 1, 3: 1 }, { 4: 1, 5: 1 }, { 3: 1, 4: 1 }, { 1: 1, 2: 1 },
  { 1: 3 }, { 2: 3 }, { 3: 3 }, { 4: 3 }, { 5: 3 },
  { 1: 1, 3: 1, 5: 1 }, { 1: 1, 2: 1, 4: 1 }, { 2: 1, 3: 1, 5: 1 }, { 3: 1, 4: 1, 5: 1 }, { 1: 1, 3: 1, 4: 1, 5: 1 }, { many: 9 }];
const size = ({ many = 0, ...needs }) => many + Object.values(needs).reduce((a, b) => a + b, 0), fits = ({ many = 0, ...needs }, sorts) => size(sorts) >= many && Object.entries(needs).every(([sort, n]) => (sorts[sort] || 0) >= n);
/** sorts: wie oft der Klops welche Sorte getroffen hat -> Nummer des Klassikers oder -1. had: Was es schon gab, kommt nur dran, wenn nichts Neues passt */
export function classic(sorts, had) {
  const heavy = one => size(one) * 10 + Object.keys(one).length - (had?.has(CLASSICS.indexOf(one)) ? 1000 : 0);
  return CLASSICS.reduce((best, one, i) => fits(one, sorts) && (best < 0 || heavy(one) > heavy(CLASSICS[best])) ? i : best, -1);
}
