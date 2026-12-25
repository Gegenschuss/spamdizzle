// Dosenwall: Bild, Ton und Bedienung. Die Regeln stehen in wall.js, der Rahmen drumherum in arcade.js. Gebaut wird da, wo man hintippt: Ein Platz
// klappt einen Fächer auf. Tastatur: Pfeile wählen einen Platz, Ziffern oder Eingabe bauen, R rülpst, E und I zaubern.

import { ART, BOSS, CREAM, INK, LETTER, MAIL, foe, paint, sheet } from "./art.js";
import { el, number, t } from "./core.js";
import { dice } from "./match.js";
import { STAMP } from "./micro.js";
import { BACK, BAR, BODY, BURP, EXTRA, HIGH, LAST, LID, MIDDLE, MOBS, PLATE, RATTLE, ROOM, SPARE, TALL, TEA, TEMPO, TOOLS, WARN, WIDE, Wall, level } from "./wall.js";

const GOLD = "#ffd21f", RED = "#e0304f", GREEN = "#2fb36a", MINT = "#8dffb9", STEEL = "#c9d4da", GRAVY = "#8a4a24", SHINE = "#b5683a", PUREE = "#ffe08a", BRIGHT = "#fff0ba", SHADE = "#eec25f", [MX, MY] = MIDDLE;
const PICTURE = { pill: ART[1], crown: ART[2], chip: ART[3], fish: ART[4], parcel: ART[5], letter: LETTER }, CRUMBS = { pill: "#9cc0ff", chip: "#7fe0a8", crown: GOLD, parcel: "#ffbe7a", fish: "#d3b8ff", boss: RED };
const DEVICE = {   // von oben gesehen, die Kanone dreht sich eigens
  klops: [["M50 14A36 36 0 1 1 49.900 14Z", STEEL], ["M50 26A24 24 0 1 1 49.900 26Z", "#8fa3ad"]],
  jelly: [["M10 82H90L84 92H16Z", STEEL], ["M20 82Q14 60 24 44Q32 22 50 22Q68 22 76 44Q86 60 80 82Z", "#ff8fa8"], ["M34 46Q38 34 48 32", "", "#fff", 7], ["M40 62h.1M58 56h.1M62 72h.1", "", GREEN, 9]],
  stamp: STAMP, shred: [["M22 10H78V44H22Z", "#fff"], ["M32 20H68M32 30H56", "", "#8fa3ad", 5], ["M8 40H92V66H8Z", "#4a4f66"], ["M18 53H82", "", RED, 6], ["M22 66V88M36 66V94M50 66V86M64 66V94M78 66V88", "", "#fff", 8]],
};
const BARREL = [["M40 50H60V98H40Z", "#4a4f66"], ["M36 84H64V98H36Z", RED], ["M50 32A18 18 0 1 1 49.900 32Z", "#ffb1bd"]];
const LIDDED = [["M14 64Q14 24 50 24Q86 24 86 64Z", STEEL], ["M8 64H92V76H8Z", "#8fa3ad"], ["M43 12H57V25H43Z", RED], ["M28 52Q32 38 44 34", "", "#fff", 6]], UP = [["M50 8L88 48H66V90H34V48H12Z", GOLD]], PURSE = [["M50 10A40 40 0 1 1 49.900 10Z", GOLD], ["M50 26V74M38 38Q50 26 62 38M38 62Q50 74 62 62", "", INK, 7]];
const FINGER = [["M40 14Q50 2 60 14V46L80 52Q91 56 89 68L82 94H44L20 68Q16 56 28 56L40 64Z", CREAM]], PAGE = [["M14 20H86V90H14Z", "#fff"], ["M14 20H86V40H14Z", RED], ["M32 10V28M68 10V28", "", INK, 7], ["M30 56H70M30 72H58", "", "#8fa3ad", 6]];
/** Womit sich Spam gegen welches Gerät verkleidet: Kochtopf, Gummistiefel, falsche Nase, Klarsichtfolie. Dazu Versatz und Größe, gemessen am Spam */
const COSTUME = {
  klops: [["M20 42Q20 12 50 12Q80 12 80 42Z", STEEL], ["M44 12Q50 2 56 12", "", INK, 6], ["M10 40H90V51H10Z", "#8fa3ad"], ["M32 32Q34 22 44 20", "", "#fff", 6]],
  jelly: [["M14 48H42V74L52 78V92H14Z", GREEN], ["M58 48H86V74L96 78V92H58Z", GREEN], ["M14 58H42M58 58H86", "", "#fff", 6]],
  stamp: [["M28 26A17 17 0 1 1 27.900 26ZM72 26A17 17 0 1 1 71.900 26Z", "#ffffffaa", INK, 6], ["M45 40H55", "", INK, 6], ["M50 38Q66 56 58 66Q50 72 42 66Q34 56 50 38Z", "#ffb0a0"], ["M50 70Q34 66 24 82Q40 90 50 80Q60 90 76 82Q66 66 50 70Z", "#5a3218"]],
  shred: [["M6 6H94V94H6Z", "#cdeaf655", "#fff", 5], ["M20 62L62 20M34 74L74 34", "", "#ffffffcc", 6]],
}, WHERE = { klops: [0, -.78, 1.5], jelly: [0, .72, 1.35], stamp: [0, -.02, 1.35], shred: [0, 0, 2.5] };
const LABEL = { klops: [t("Klopswerfer"), t("trifft einen nach dem anderen")], jelly: [t("Sülze"), t("bremst und entlarvt")], stamp: [t("Stempel"), t("schickt zurück")], shred: [t("Schredder"), t("trifft alles, auch nette Post")] };
/** Der Spammer schreibt eine Rundmail, bevor die nächste Welle verkleidet kommt. Hat kein Gerät herausgeragt, ist er ratlos. */
const MEMO = { klops: t("Rundmail: Helmpflicht! Klopse wirken halb."), jelly: t("Rundmail: Gummistiefel an! Sülze wirkt halb."), stamp: t("Rundmail: Falsche Nasen auf! Stempel wirken halb."), shred: t("Rundmail: Alles laminieren! Schredder wirken halb."), "": t("Rundmail: Keiner weiß, woran es liegt.") };
/** Oma hilft nach jeder Niederlage ein bisschen mehr */
const GIFT = [t("Oma hat {0} Pfand dazugelegt.", number.format(EXTRA)), t("Oma hat Honig in die Soße gerührt. Alles klebt ein bisschen."), t("Oma hat schon mal einen Klopswerfer hingestellt."), t("Oma schreibt heute doppelt so viel.")];
const FOES = [t("Unzustellbar"), t("Terminkalender"), t("Der Hintern")];
const LINES = {
  start: [t("Ich bin randvoll. Zum ersten Mal. Bitte nicht füttern!"), t("Kein Bissen mehr! Nicht mal ein kleiner!")], leak: [t("Mampf. Mist. Das war Reflex."), t("Ich wollte nicht! Es war so nah am Mund.")], rattle: [t("Uff. Der Deckel hebt sich schon."), t("Es klappert. Das bin ich.")],
  post: [t("Kräutertee von Oma! Da ist wieder Platz."), t("Omas Tee. Ich höre es gluckern.")], torn: [t("Das war Omas Tee! Jetzt ist es Konfetti."), t("Der Schredder kennt keine Freunde.")], shred: [t("Der Schredder liest nicht. Tipp drauf: Deckel zu.")], fish: [t("Ein Fisch im Umschlag!"), t("Wusst ich’s doch. Briefe riechen nicht.")],
  ready: [t("Da kommt was hoch. Tipp mich mal an! Oder warte, dann wird es größer.")], burp: [t("Entschuldigung."), t("Das war kein Magen, das war ein Wetterbericht.")], wrong: [t("Falsche Seite. Hinten hört mich keiner.")], bounce: [t("Der will zu mir? Warum denn immer zu mir?")], date: [t("Termine! Ganztägig! Ich habe schon gegessen!")],
  rear: [t("Moment. Hinter mir kommt auch was?")], out: [t("Hinten wird es leerer. Wie praktisch. Wie seltsam."), t("Ich habe gerade Platz. Ich frage lieber nicht, warum.")], shut: [t("Der stempelt meine Küche ab! Tipp drauf, dann geht es wieder.")], hush: [t("Es ist so still. Das gefällt mir nicht.")], won: [t("Alle weg. Ich mache kurz den Deckel auf.")], lost: [t("Pffff. Jetzt ist der Deckel ab.")],
};
const EFFECT = { EXPUNGE: [t("Ein kleiner Knall"), t("Ein ordentlicher Knall"), t("Alles in Fetzen")], IDLE: [t("Kurz stillgehalten"), t("Schön stillgehalten"), t("Alles eingeschlafen")] };

/** Für die Karte vor dem Level */
export function brief(k) {
  const { mails } = level(k), card = { count: ROOM, label: t("Platz im Bauch"), per: SPARE }, aims = [[t("Spam"), MAIL, mails]];
  if (k > LAST) return { ...card, how: t("Alles will zurück zum Absender, und das bist offenbar du. Halt durch, so viele Runden es geht."), aims };
  return { ...card, aims: [[FOES[k - 1], foe(108 + 4 * k), 1], ...aims],
    how: [t("Der ganze Spam kommt zurück und will zu Dieter. Stell Küchengeräte ins Püree, bevor der Bauch platzt."), t("Zwei Seiten, eine Engstelle, und der Spammer lernt mit: Verlass dich nicht auf ein einziges Gerät."), t("Zwei Bahnen kommen von vorn. Und eine fängt hinter Dieter an.")][k - 1],
    fresh: [t("Neu: der Rülpser. Tipp auf Dieter, wenn es leuchtet."), t("Neu: der Schredder. Er trifft alles, auch Omas Briefe. Tipp drauf, und der Deckel ist zu."), t("Neu: der Stempel. Er schickt die Dicken zurück an den Absender.")][k - 1] };
}

/** Spielt Level k auf der Bühne. Was in g steckt, sorgt der Rahmen: Zauber, Sprüche, Vorrat, Ton. */
export function play(stage, k, g) {
  const wall = new Wall(k, Math.floor(Math.random() * 1e9), g.help || 0), { plan } = wall, { noise, some } = g, calm = Boolean(g.calm?.matches), stop = new AbortController(), sheets = new Map(), rings = [], bits = [], words = [];
  let ctx = null, scale = 1, backdrop = null, open = -1, brisk = 0, hold = 0, clock = 0, last = 0, next = 0, shake = 0, gulp = 0, glad = 0, sad = 0, quiet = 0, reading = 0, spoken = -9, busy = false, over = false, shown = "", size = 0, puff = 0;
  const told = new Set(), at = (x, y) => `left: ${x / WIDE * 100}%; top: ${y / HIGH * 100}%`, on = (act, more = {}, ...inside) => el("button", { type: "button", ...more, on: { click: act } }, ...inside);
  const canvas = el("canvas", { className: "wall-board", "aria-hidden": "true" }), purse = el("b", {}), course = k > LAST ? on(() => { if (wall.hurry()) hear(); else noise.refuse(); }, { className: "wall-call" }) : el("p", { className: "wall-course" });
  const magic = Object.fromEntries(plan.spells.map(name => [name, on(() => cast(name), { className: "wall-spell", title: name === "EXPUNGE" ? t("Trifft allen Spam auf einmal") : t("Hält allen Spam an") })]));
  const spots = plan.spots.map(([x, y], i) => on(event => touch(i, !event.detail), { className: "wall-spot", style: at(x, y) })), belly = on(burp, { className: "wall-belly", style: at(MX, MY) });
  const fan = el("div", { className: "wall-fan", role: "group", "aria-label": t("Küchengeräte") }), letter = el("p", { className: "wall-memo off", role: "status" }), hint = el("p", { className: "wall-memo wall-hint off", "aria-hidden": "true" }), finger = icon(FINGER);
  finger.className = "wall-finger";
  const root = el("div", { className: "wall" }, canvas, el("div", { className: "wall-top" }, el("p", { className: "wall-purse", title: t("Pfand") }, icon(PURSE), el("span", { className: "unseen", textContent: t("Pfand") + ": " }), purse), course, ...Object.values(magic)), el("div", { className: "wall-spots" }, belly, ...spots, fan, finger), letter, hint);

  // --- Zeichnen ---

  function icon(...layers) { const one = el("canvas", { width: 96, height: 96, "aria-hidden": "true" }), c = one.getContext("2d"); c.scale(.96, .96); c.translate(7, 7); c.scale(.86, .86); layers.forEach((shapes, i) => paint(c, shapes, !i)); return one; }
  function stamped(name, wide, shapes, sticker = true) {   // jedes Bild nur einmal malen
    const key = name + wide;
    if (!sheets.has(key)) sheets.set(key, sheet(wide * scale, c => { if (sticker) { c.translate(7, 7); c.scale(.86, .86); } paint(c, shapes, sticker); }));
    return sheets.get(key);
  }
  const put = (image, x, y, wide) => ctx.drawImage(image, x - wide / 2, y - wide / 2, wide, wide);
  const disc = (c, x, y, r, fill, line = "", wide = 0) => { c.beginPath(); c.arc(x, y, r, 0, 7); if (fill) { c.fillStyle = fill; c.fill(); } if (wide) { c.strokeStyle = line; c.lineWidth = wide; c.stroke(); } };
  /** Tischtuch, Teller, Püree und die Soßenbahnen: alles, was sich nicht bewegt */
  function scenery() {
    backdrop = el("canvas", { width: canvas.width, height: canvas.height });
    const c = backdrop.getContext("2d"), random = dice(k + 40), round = (r, seed, wild = .03) => { const roll = dice(seed), out = Array.from({ length: 16 }, () => r * (1 - wild + roll() * wild * 2)); c.beginPath(); for (let i = 0; i <= 128; i++) { const a = i / 8, j = Math.floor(a), u = a - j, v = u * u * (3 - 2 * u), far = out[j % 16] * (1 - v) + out[(j + 1) % 16] * v; c.lineTo(MX + Math.cos(i / 128 * Math.PI * 2) * far, MY + Math.sin(i / 128 * Math.PI * 2) * far * (r > 200 ? TALL : 1)); } c.closePath(); };
    const oval = (r, down, fill, line, wide) => { c.beginPath(); c.ellipse(MX, MY + down, r, r * TALL, 0, 0, 7); if (fill) { c.fillStyle = fill; c.fill(); } if (wide) { c.strokeStyle = line; c.lineWidth = wide; c.stroke(); } };
    c.scale(scale, scale);
    c.lineCap = c.lineJoin = "round";
    c.fillStyle = "#f3d3da"; c.fillRect(0, 0, WIDE, HIGH);
    c.fillStyle = "#e9a9b6"; for (let x = 0; x < WIDE; x += 100) c.fillRect(x, 0, 50, HIGH);
    c.fillStyle = "#d4566f52"; for (let y = 0; y < HIGH; y += 100) c.fillRect(0, y, WIDE, 50);
    oval(PLATE + 4, 12, "#3b0a1826");
    oval(PLATE + 3, 0, "#fff", INK, 5);
    oval(PLATE - 22, 0, "", "#c9d4da", 3);
    for (let i = 0; i < 36; i++) disc(c, MX + Math.cos(i / 18 * Math.PI) * (PLATE - 9), MY + Math.sin(i / 18 * Math.PI) * (PLATE - 9) * TALL, 5, i % 2 ? "#4b86f5" : RED);
    round(PLATE - 30, 5); c.fillStyle = SHADE; c.fill();
    round(PLATE - 38, 5); c.fillStyle = PUREE; c.fill();
    c.strokeStyle = SHADE; c.lineWidth = 5;
    for (let i = 0; i < 46; i++) { const a = random() * 7, r = 90 + random() * 150, x = MX + Math.cos(a) * r, y = MY + Math.sin(a) * r * TALL; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 14, y - 11, x + 30, y - 1); c.stroke(); }
    const way = (wide, color, dash = []) => { c.strokeStyle = color; c.lineWidth = wide; c.setLineDash(dash); for (const line of wall.tracks) { c.beginPath(); line.forEach(([x, y]) => c.lineTo(x, y)); c.stroke(); } c.setLineDash([]); };
    way(52, INK); way(44, GRAVY); way(30, "#9c562b"); c.globalAlpha = .8; way(5, SHINE, [22, 46]); c.globalAlpha = 1;
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.3 + random() * .4, x = MX + Math.cos(a) * (PLATE - 12), y = MY + Math.sin(a) * (PLATE - 12) * TALL; if (wall.tracks.flat().every(([u, v]) => Math.hypot(u - x, v - y) > 44)) { disc(c, x, y, 13, "#7ed957", INK, 3.5); c.strokeStyle = "#d8ffc4"; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 7, 3.4, 4.6); c.stroke(); } }
    round(BODY + 34, 21, .05); c.fillStyle = SHADE; c.fill(); c.strokeStyle = INK; c.lineWidth = 3.5; c.stroke();
    c.save(); c.translate(0, -5); round(BODY + 26, 21, .05); c.fillStyle = BRIGHT; c.fill(); c.restore();
  }
  function machine(one) {
    const { x, y, name, step = 0 } = one, wobble = name === "jelly" && !calm ? Math.sin(clock * 5 + x) * .05 : 0, kick = one.did === undefined ? 0 : Math.max(0, 1 - (wall.time - one.did) * 5), wide = 54 + step * 5;
    disc(ctx, x, y + 9, 25, "#3b0a1833");
    ctx.save();
    ctx.translate(x, y);
    if (one.shut) ctx.globalAlpha = .5;
    if (name === "stamp") ctx.translate(0, -8 + kick * 12);
    ctx.scale(1 + wobble, 1 - wobble);
    put(stamped(name, wide, DEVICE[name]), 0, 0, wide);
    if (name === "klops") { ctx.rotate(-one.turn); ctx.translate(0, -kick * 5); put(stamped("rohr", wide, BARREL, false), 0, 0, wide); }
    ctx.restore();
    for (let i = 0; i < step; i++) disc(ctx, x - 7 + i * 14 + (step === 1 ? 7 : 0), y + wide / 2 + 3, 5.5, GOLD, INK, 2.5);
    if (one.lid) { const up = calm ? 0 : Math.abs(Math.sin(clock * 16)) * 4 + Math.max(0, one.lid - LID + .2) * 120; put(stamped("deckel", 70, LIDDED), x, y - 8 - up, 70); }
    if (wall.guard === name || wall.coming === name) { ctx.setLineDash([8, 6]); disc(ctx, x, y, 37, "", RED, 4); ctx.setLineDash([]); if (wall.guard === name) text("½", x + 32, y - 28, 24, "#fff", RED); }
    if (one.shut) { ctx.save(); ctx.translate(x, y); ctx.rotate(-.2); text(t("Gesperrt"), 0, 0, 17, "#fff", RED); ctx.restore(); }
  }
  function text(what, x, y, high, fill = CREAM, line = INK) { ctx.font = `${high}px Shrikhand, Barlow, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; ctx.strokeStyle = line; ctx.lineWidth = Math.max(5, high * .26); ctx.strokeText(what, x, y); ctx.fillStyle = fill; ctx.fillText(what, x, y); }
  function range(x, y, r, color) { disc(ctx, x, y, r, color + "2e"); ctx.setLineDash([7, 6]); disc(ctx, x, y, r, "", INK, 2.5); ctx.setLineDash([]); }
  const word = (x, y, what, { high = 20, fill = CREAM, long = .9 } = {}) => { const half = high * what.length * .28 + 6; words.push({ x: Math.max(half, Math.min(WIDE - half, x)), y, what, high, fill, long, age: 0 }); };
  const burst = (x, y, color, many = 9, fast = 140) => { for (let i = 0; i < (calm ? Math.min(3, many) : many); i++) { const a = Math.random() * 7, v = fast * (.4 + Math.random()); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, wide: 2 + Math.random() * 5, color, age: 0, long: .4 + Math.random() * .4 }); } };
  const ring = (x, y, r, color, long = .4) => rings.push({ x, y, r, color, long, age: 0 });
  const aged = (list, dt) => { for (let i = list.length - 1; i >= 0; i--) if ((list[i].age += dt) >= list[i].long) list.splice(i, 1); return list; };

  /** Dieter auf dem Püreeberg. Unten am Bauch die Leiste, wie voll es ist; oben herum der Rülpser in drei Stufen. */
  function dieter() {
    const near = wall.mobs.reduce((least, mob) => mob.good ? least : Math.min(least, wall.far(mob)), 999), full = 1 - wall.room / ROOM, { power, plot, boss } = wall, tight = wall.room <= RATTLE && wall.state === "play";
    const now = power && plot && boss && Math.hypot(boss.x - MX, (boss.y - MY) / TALL) < BURP.range[power - 1], glow = now ? .5 + Math.sin(clock * 16) * .5 : power / 3, breath = calm ? 0 : Math.sin(clock * (power ? 5 + power * 2 : 2.4)) * (.012 + power * .009), jump = tight && !calm ? Math.sin(clock * 34) * .035 : 0;
    if (power) { ctx.globalAlpha = .25 + glow * .5; disc(ctx, MX, MY, BODY + 12 + power * 5 + (calm ? 0 : Math.sin(clock * 6) * 4), "#8dffb9"); ctx.globalAlpha = 1; }
    if (plan.foe === "rear") { const push = calm ? 0 : Math.max(puff * 10, plot ? (1 - plot.left / WARN) * 14 : 0), low = wall.storm > 0 ? 6 : 0; put(stamped("hintern", 104, g.foe || foe(120)), MX, MY - 74 - push + low, 104 + push * 2); for (let i = 0; i < 4; i++) disc(ctx, MX - 30 + i * 20, MY - 134 - push, 7, i < wall.notches ? RED : "#7ed957", INK, 3); }
    ctx.save();
    ctx.translate(MX, MY + 46);
    ctx.rotate(jump);
    ctx.scale(1 + full * .3 + breath + (gulp > 0 ? gulp * .3 : 0), 1 - breath - (gulp > 0 ? gulp * .25 : 0));
    put(g.face(glad > 0 ? "glad" : sad > 0 || wall.state === "lost" ? "sad" : near < 130 || gulp > 0 ? "open" : "calm"), 0, -46, 164);
    ctx.restore();
    ctx.lineCap = "butt";
    const r = BODY + 28, gauge = (from, to, color, thick) => { ctx.beginPath(); ctx.arc(MX, MY, r, from, to); ctx.strokeStyle = color; ctx.lineWidth = thick; ctx.stroke(); };
    for (let i = 0; i < 3; i++) { const from = Math.PI * 1.06 + i * Math.PI * .3, much = Math.min(1, Math.max(0, wall.gas / BURP.step - i)); gauge(from - .02, from + Math.PI * .28 + .02, INK, 13); gauge(from + .02, from + Math.PI * .28 - .02, "#5a3a20", 7); if (much) gauge(from + .02, from + .02 + (Math.PI * .28 - .04) * much, much === 1 ? MINT : "#7ed957", 7); }
    gauge(.13, Math.PI - .13, INK, 21);
    for (let i = 0; i < ROOM; i++) { const wide = (Math.PI - .36) / ROOM, from = Math.PI - .18 - (i + 1) * wide, used = i < ROOM - wall.room; gauge(from + .015, from + wide - .015, used ? tight && Math.sin(clock * 12) > 0 ? "#fff" : i < ROOM - RATTLE - 1 ? "#ff8fa8" : RED : "#fff0ba", 13); }
    if (power === 3 || now) text(t("Rülps!"), MX, MY + BODY + 58, 27, MINT);
  }
  /** Was der Endgegner gleich tut: ein Stempel fällt, ein Kalenderblatt geht ab */
  function plots() {
    const { plot, boss } = wall, ahead = plot ? 1 - plot.left / WARN : 0;
    if (boss && plan.foe === "date") for (let i = 0; i < wall.pages; i++) put(stamped("blatt", 30, PAGE), boss.x - 22 + i * 22, boss.y - 58 - (plot && i === wall.pages - 1 ? ahead * 24 : 0), 30 + (plot && i === wall.pages - 1 ? ahead * 18 : 0));
    for (const i of plot?.spots || []) { const [x, y] = plan.spots[i], wide = 60 + (1 - ahead) * 40; ctx.globalAlpha = .25 + ahead * .4; disc(ctx, x, y + 6, 18 + ahead * 24, INK); ctx.globalAlpha = 1; put(stamped("stempel", 80, STAMP), x, y - 12 - (1 - ahead) * 110, wide); }
  }
  function crowd() {
    for (const mob of [...wall.mobs].sort((a, b) => a.y - b.y)) {
      const { size: small } = MOBS[mob.kind], big = small * 2.1, kind = mob.hidden ? "letter" : mob.kind, still = wall.frozen && !mob.good, bob = still || calm ? 0 : Math.sin(clock * 9 + mob.id) * 2;
      ctx.save();
      ctx.translate(mob.x, mob.y + bob);
      ctx.rotate(calm ? 0 : mob.kind === "chip" ? mob.way / 22 : Math.sin(clock * 7 + mob.id) * .1);
      if (mob.hit !== undefined && wall.time - mob.hit < .09) ctx.scale(1.16, .88);
      put(stamped(kind, big, kind === "boss" ? g.foe || BOSS : PICTURE[kind]), 0, 0, big);
      if (mob.coat && !mob.hidden) { const [dx, dy, much] = WHERE[mob.coat], wide = small * much; if (mob.kind === "chip" && !calm) ctx.rotate(-mob.way / 22); put(stamped("kostüm" + mob.coat, wide, COSTUME[mob.coat], false), dx * small, dy * small, wide); }
      ctx.restore();
      if (still) { ctx.globalAlpha = .45; ctx.fillStyle = "#cdeaf6"; ctx.fillRect(mob.x - small, mob.y - small, small * 2, small * 2); ctx.globalAlpha = 1; }
      if (mob.slow < 1 && !mob.good) { ctx.globalAlpha = .55; ctx.beginPath(); ctx.ellipse(mob.x, mob.y + small * .8, small * .9, small * .35, 0, 0, 7); ctx.fillStyle = "#ff8fa8"; ctx.fill(); ctx.globalAlpha = 1; }
      if (mob.hp < mob.full && !mob.good) { const wide = small * 1.6, up = mob.y - small - (mob.coat === "klops" ? 24 : 11); ctx.fillStyle = INK; ctx.fillRect(mob.x - wide / 2 - 2, up, wide + 4, 9); ctx.fillStyle = mob.hp / mob.full > .4 ? "#7ed957" : "#ff7a3d"; ctx.fillRect(mob.x - wide / 2, up + 2, wide * mob.hp / mob.full, 5); }
      if (mob.good && !calm) { ctx.globalAlpha = .5 + Math.sin(clock * 6) * .3; disc(ctx, mob.x, mob.y, 27, "", GREEN, 4); ctx.globalAlpha = 1; }
    }
  }
  function draw(dt) {
    const jolt = calm ? 0 : shake * 8;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backdrop, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, (Math.random() - .5) * jolt * scale, (Math.random() - .5) * jolt * scale);
    plan.spots.forEach(([x, y], i) => {
      if (wall.tool(i)) return;
      const mine = i === open || spots[i] === document.activeElement;
      disc(ctx, x, y, 27, mine ? GOLD : wall.tools.length > 2 ? "#ffffff88" : "#ffffffcc");
      ctx.setLineDash(mine ? [] : [7, 6]); disc(ctx, x, y, 27, "", INK, mine ? 4 : 2.5); ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.lineTo(x + 8, y); ctx.moveTo(x, y - 8); ctx.lineTo(x, y + 8); ctx.lineCap = "round"; ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
    });
    const chosen = wall.tool(open), [sx, sy] = plan.spots[open] || [], show = fan.dataset.show;
    if (chosen) range(sx, sy, TOOLS[chosen.name].range[Math.min(2, chosen.step + (show === "raise" ? 1 : 0))], GOLD);
    else if (open >= 0) range(sx, sy, TOOLS[TOOLS[show] ? show : "klops"].range[0], "#ffffff");
    dieter();
    for (const one of aged(rings, dt)) { const far = one.age / one.long; ctx.globalAlpha = (1 - far) * .8; disc(ctx, one.x, one.y, one.r * (.4 + .6 * far), "", one.color, 6); ctx.globalAlpha = 1; }
    crowd();
    for (const one of wall.tools) machine(one);
    plots();
    for (const shot of wall.shots) { disc(ctx, shot.x, shot.y, 8, "#b5643a", INK, 2.5); disc(ctx, shot.x - 2, shot.y - 2, 2, "#e0a070"); }
    for (const one of aged(bits, dt)) { one.vy += 420 * dt; one.x += one.vx * dt; one.y += one.vy * dt; ctx.globalAlpha = 1 - one.age / one.long; ctx.fillStyle = one.color; ctx.fillRect(one.x - one.wide / 2, one.y - one.wide / 2, one.wide, one.wide); }
    for (const one of aged(words, dt)) { const far = one.age / one.long; ctx.globalAlpha = Math.min(1, (1 - far) * 3); text(one.what, one.x, one.y - 34 * far, one.high * (.6 + .4 * Math.min(1, one.age * 9)), one.fill); }
    ctx.globalAlpha = 1;
  }

  // --- Was geschieht, und was man davon hört ---

  function say(kind, sure = false) { if (!sure && clock - spoken < 6) return; spoken = clock; g.say(some(LINES[kind])); }
  const once = kind => { if (told.has(kind)) return; told.add(kind); say(kind, true); };
  function memo({ name }) { letter.textContent = MEMO[name]; letter.classList.remove("off"); noise.letter(true); reading = clock + 4.5; }
  const HEARD = {
    build({ x, y }) { noise.cash(); burst(x, y, GOLD, 16, 190); if (wall.tools.at(-1)?.name === "shred") once("shred"); },
    raise({ x, y, step }) { noise.cash(); burst(x, y, GOLD, 16, 190); word(x, y - 30, t("Stufe {0}", number.format(step + 1)), { high: 24, fill: GOLD }); },
    sell({ x, y }) { noise.rattle(); burst(x, y, STEEL, 14, 160); },
    free({ x, y }) { noise.swap(); ring(x, y, 44, GOLD); word(x, y - 26, t("Einspruch!"), { high: 24, fill: GOLD }); },
    hit() { if (clock - quiet > .07) { quiet = clock; noise.land(); } },
    lid({ x, y }) { noise.land(); noise.swap(); ring(x, y, 50, STEEL); word(x, y - 30, t("Deckel zu!"), { high: 22 }); },
    stamp({ x, y, rear }) { noise.land(); shake = Math.max(shake, .2); if (rear) word(x, y - 18, t("Absender: siehe Empfänger."), { high: 17, long: .9 }); else word(x, y - 18, t("Retour!"), { high: 19, fill: "#ff8fa8", long: .6 }); },
    shred({ x, y, step }) { ring(x, y, TOOLS.shred.range[step], "#fff", .3); noise.rattle(); },
    jelly({ x, y, step }) { if (Math.random() < .3) ring(x, y, TOOLS.jelly.range[step], "#ff8fa8", .6); },
    dead({ x, y, kind, worth, ready, id }) { const big = kind === "boss"; if (big) noise.boom(1.4); else noise.crunch(1 + id % 6, 2); burst(x, y, CRUMBS[kind], big ? 60 : 9, big ? 340 : 140); word(x, y - 14, "+" + number.format(worth), { high: 17 + Math.min(12, worth), fill: GOLD, long: .7 }); if (ready) { noise.star(ready); ring(MX, MY, BODY + 40, "#8dffb9"); once("ready"); } },
    leak({ kind }) { gulp = .4; sad = 1.2; shake = Math.max(shake, .7); noise.crunch(1, 4); noise.burp(.35, .12); burst(MX, MY - 20, CRUMBS[kind], 14, 170); word(MX, MY - 74, "−" + number.format(MOBS[kind].bites || 1), { high: 34, fill: "#ff8fa8" }); say("leak"); },
    bell({ lane }) { const [x, y] = wall.tracks[lane].find(([a, b]) => a > 16 && a < WIDE - 16 && b > 96 && b < HIGH - 20) || MIDDLE; noise.letter(true); ring(x, y, 60, GREEN, 1); word(x, y - 20, t("Post von Oma!"), { high: 21, fill: MINT, long: 1.6 }); },
    post() { glad = 1.2; noise.letter(false); word(MX, MY - 74, t("Kräutertee! +{0}", number.format(TEA)), { high: 25, fill: MINT, long: 1.2 }); say("post"); },
    torn({ x, y }) { noise.refuse(); sad = 1.5; burst(x, y, "#fff", 24, 170); word(x, y - 20, t("Ups. Das war Oma."), { high: 23, fill: "#ff8fa8", long: 1.6 }); say("torn", true); },
    unmask({ x, y }) { noise.born(); word(x, y - 24, t("Phishing!"), { high: 21, fill: "#d3b8ff" }); say("fish"); },
    hurry() { noise.forward(); },
    rattle() { noise.rattle(); shake = Math.max(shake, .5); say("rattle", true); },
    out({ kind }) { puff = 1; noise.burp(.25); burst(MX, MY - 100, "#b9d65c", 14, 150); word(MX, MY - 150, "+" + number.format(MOBS[kind].bites || 1), { high: 24, fill: MINT }); once("out"); },
    wrong() { say("wrong", true); },
    memo(one) { memo(one); },
    burp({ power, range: far }) { noise.burp(.4 + power * .3); noise.boom(.3 + power * .3); shake = .5 + power * .4; gulp = .5; for (let i = 0; i < 3; i++) ring(MX, MY, far * (.6 + i * .2), "#7ed957", .4 + i * .15); burst(MX, MY, "#b9d65c", 18 + power * 16, 220 + power * 90); word(MX, MY - 80, [t("Rülps."), t("RÜLPS!"), t("RÜÜÜLPS!")][power], { high: 30 + power * 12, fill: MINT, long: 1.2 }); say("burp"); },
    wave({ wave, last: end, boss }) { noise.alarm(); g.shout(boss ? t("Der Endgegner!") : end ? t("Letzte Welle!") : t("Welle {0}", number.format(wave)), boss ? "#ff7a3d" : CREAM); if (boss) once(plan.foe); if (end) g.hurry?.(true); },
    plot() { noise.tick(); },
    foiled({ x, y }) { noise.magic(); word(x, y - 50, plan.foe === "date" ? t("Termin geplatzt!") : t("Abgewehrt!"), { high: 26, fill: MINT, long: 1.2 }); },
    page({ double, x, y }) { noise.forward(); ring(x, y, 120, "#4b86f5"); word(x, y - 46, double ? t("Doppelbuchung!") : t("Vorverlegt!"), { high: double ? 32 : 24, fill: "#9cc0ff", long: 1.4 }); },
    notch({ left }) { noise.zap(); shake = Math.max(shake, .3); word(MX, MY - 150, left ? t("Salve gestoppt!") : t("Er kann nicht mehr!"), { high: 26, fill: GOLD, long: 1.2 }); },
    hush() { say("hush", true); },
    shut({ x, y }) { noise.refuse(); noise.land(); shake = Math.max(shake, .4); ring(x, y, 60, RED); burst(x, y, RED, 10, 90); once("shut"); },
    puff({ all }) { puff = 1; noise.burp(all ? 1 : .4); if (all) { shake = 1; g.shout(t("Alles auf einmal!"), "#ff7a3d"); } },
    cast({ spell, strength }) { if (spell === "EXPUNGE") { noise.boom(1 + strength * .3); shake = .7 + strength * .4; for (const mob of wall.mobs) if (!mob.good) burst(mob.x, mob.y, "#ff7a3d", 8, 220); } else noise.magic(); },
    risen() { noise.growl(); shake = 1; g.shout(t("Rappelt sich auf!"), "#ff7a3d"); },
    beaten({ x, y }) { noise.boom(1.6); shake = 1.4; burst(x, y, RED, 60, 340); burst(x, y, GOLD, 40, 260); },
  };
  function hear(events = wall.events.splice(0)) { for (const { what, ...one } of events) HEARD[what]?.(one); }

  /** Zauber und letzter Schlag: Solange das Minispiel läuft, steht der Wall still. */
  async function ask(what) {
    busy = true;
    const strength = what === "FINALE" ? await g.finale() : await g.spell(what, EFFECT[what]);
    busy = false;
    if (over || stop.signal.aborted) return;
    wall.events = [];
    wall.release(strength ?? 0);
    hear();
  }
  function cast(name) { if (!busy && wall.wave && wall.cast(name)) ask(name).catch(fail); else noise.refuse(); }
  function burp() { if (wall.burp()) hear(); else { noise.pick(); gulp = Math.max(gulp, .15); } }
  /** Der Deckel ist ab. Aus dem Vorrat lässt sich noch Platz schaffen, sonst ist Schluss. */
  async function lost() {
    busy = true;
    shake = 1.2;
    noise.boom(1);
    burst(MX, MY, "#ffb1bd", 60, 330);
    say("lost", true);
    const more = await g.more(t("Platz im Bauch"));
    busy = false;
    if (over || stop.signal.aborted) return;
    wall.events = [];
    if (wall.revive(more)) hear(); else end({ won: false, score: wall.score, stars: 0, spare: 0 });
  }
  function won() {
    busy = true;
    glad = 9;
    say("won", true);
    noise.win();
    for (let i = 0; i < 5; i++) burst(120 + i * 90, 300 + i % 2 * 120, [GOLD, "#8dffb9", "#ff8fa8", "#9cc0ff", "#fff"][i], 26, 260);
    next = clock + 1.1;
  }

  // --- Bedienung ---

  /** Ein Platz klappt seinen Fächer auf, ein abgestempeltes Gerät läuft wieder, und ein Schredder bekommt den Deckel */
  function touch(i, keyed = false) {
    const one = wall.tool(i);
    if (busy) return;
    if (one?.shut) { wall.tap(i); return hear(); }
    if (open === i) return fold();
    const lid = wall.tap(i);
    hear();
    if (!lid) noise.pick();
    unfold(i, keyed);
    if (lid) brisk = clock + 2.4;   // Der Deckel hat es eilig: nicht langsamer werden, und der Fächer geht von allein zu
  }
  function fold(back = false) {
    clearTimeout(hold);
    if (back && open >= 0) spots[open].focus({ preventScroll: true });
    open = -1;
    brisk = 0;
    fan.replaceChildren();
    hint.classList.add("off");
  }
  const about = name => name === "raise" ? t("Ausbauen: {0}, Stufe {1}", LABEL[wall.tool(open)?.name]?.[0], number.format(wall.tool(open)?.step + 2)) : name === "sell" ? t("Halten zum Verkaufen") : `${LABEL[name][0]}: ${LABEL[name][1]}`;
  /** Die Blasen stehen im Halbkreis um den Platz, zur Mitte hin: Da ist immer Luft */
  function unfold(i, keyed) {
    fold();
    open = i;
    const one = wall.tool(i), [x, y] = plan.spots[i], names = one ? [...one.step < 2 ? ["raise"] : [], "sell"] : plan.tools, wide = one ? 1.15 : .92, to = Math.atan2(MY - y, MX - x), low = (value, least, most) => Math.min(most, Math.max(least, value));
    const places = names.map((_, n) => to + (n - (names.length - 1) / 2) * wide).map(a => [low(x + Math.cos(a) * 114, 50, WIDE - 50), low(y + Math.sin(a) * 114, 134, HIGH - 100)]).sort((a, b) => Math.abs(a[1] - b[1]) > 40 ? a[1] - b[1] : a[0] - b[0]);
    names.forEach((name, n) => {
      const price = name === "sell" ? Math.floor(one.paid * BACK) : name === "raise" ? wall.price(one.name, one.step + 1) : wall.price(name), peek = () => { fan.dataset.show = name; hint.textContent = about(name); hint.classList.remove("off"); };
      const button = el("button", { type: "button", className: "wall-pick", style: at(...places[n]), "aria-label": `${about(name)}, ${number.format(price)} ${t("Pfand")}`, on: { focus: peek, pointerenter: peek } }, name === "sell" ? icon(PURSE) : name === "raise" ? icon(UP) : name === "klops" ? icon(DEVICE.klops, BARREL) : icon(DEVICE[name]), el("i", { textContent: (name === "sell" ? "+" : "") + number.format(price) }));
      Object.assign(button.dataset, { act: name, price });
      if (name === "sell") holding(button); else button.addEventListener("click", () => reach(name));
      fan.append(button);
      if (!n) { fan.dataset.show = name; hint.textContent = one ? about(name) : t("Was soll hier stehen?"); }
    });
    hint.classList.remove("off");
    if (keyed) fan.firstChild.focus({ preventScroll: true });
  }
  /** Verkaufen nur mit gedrückt gehaltenem Finger oder gehaltener Taste, ein Fehltipp soll nichts kosten. Vorleseprogramme klicken ohne Finger, das zählt sofort. */
  function holding(button) {
    const stopIt = () => { clearTimeout(hold); button.classList.remove("held"); }, go = () => { stopIt(); button.classList.add("held"); hold = setTimeout(() => reach("sell"), 600); }, press = event => event.key === "Enter" || event.key === " ";
    button.addEventListener("pointerdown", go);
    for (const what of ["pointerup", "pointerleave", "pointercancel", "blur", "keyup"]) button.addEventListener(what, stopIt);
    button.addEventListener("contextmenu", event => event.preventDefault());
    button.addEventListener("keydown", event => { if (!press(event)) return; event.preventDefault(); if (!event.repeat) go(); });
    button.addEventListener("click", event => { if (!event.detail && !event.pointerType) reach("sell"); });
  }
  function reach(name) {
    if (over || busy || open < 0) return;
    const i = open, keyed = fan.contains(document.activeElement);
    if (name === "sell" ? wall.sell(i) : name === "raise" ? wall.raise(i) : wall.build(i, name)) { fold(keyed); hear(); return; }
    noise.refuse();
    hint.textContent = t("Dafür fehlen noch {0} Pfand.", number.format(Math.max(0, (name === "raise" ? wall.price(wall.tool(i).name, wall.tool(i).step + 1) : wall.price(name)) - wall.money)));
  }
  const write = (node, what) => { if (node.textContent !== what) node.textContent = what; };
  function panel() {
    const label = (button, what) => { if (button.getAttribute("aria-label") !== what) button.setAttribute("aria-label", what); }, off = (node, still) => node.classList.toggle("off", still);
    write(purse, number.format(wall.money));
    write(course, wall.idle ? t("Nächste Welle!") : wall.wave ? t("Welle {0}/{1}", number.format(wall.wave), number.format(plan.waves.length)) : "");
    if (k > LAST) course.disabled = busy || !wall.idle;
    off(letter, !reading);
    letter.nextSibling.classList.toggle("under", Boolean(reading));
    for (const button of fan.children) button.classList.toggle("poor", button.dataset.act !== "sell" && Number(button.dataset.price) > wall.money);
    const pointing = k === 1 && !wall.begun && !busy;
    finger.hidden = !pointing;
    if (pointing) { const goal = open < 0 ? spots[wall.best()] : fan.firstChild; if (finger.style.left !== goal.style.left || finger.style.top !== goal.style.top) Object.assign(finger.style, { left: goal.style.left, top: goal.style.top }); }
    for (const [name, button] of Object.entries(magic)) { write(button, wall.spells[name] > 1 ? `${name} ${number.format(wall.spells[name])}` : name); button.disabled = busy || !wall.spells[name] || !wall.wave; }
    spots.forEach((button, i) => { const one = wall.tool(i); label(button, one ? t("Platz {0}: {1}, Stufe {2}", number.format(i + 1), LABEL[one.name][0], number.format(one.step + 1)) + (one.shut ? ", " + t("Gesperrt") : one.lid ? ", " + t("Deckel zu!") : "") : t("Platz {0}: frei", number.format(i + 1))); button.setAttribute("aria-expanded", i === open); });
    label(belly, wall.power ? t("Rülpsen, Stufe {0}", number.format(wall.power)) : t("Rülpser: noch leer"));
    const key = [wall.room, wall.score, wall.left, Math.ceil(wall.life * 100)].join();
    if (key === shown) return;
    shown = key;
    g.show({ count: wall.room, score: wall.score, bar: BAR, aims: [...plan.foe ? [[FOES[k - 1], g.foe || foe(108 + 4 * k), Math.ceil(wall.life * 100)]] : [], [t("Spam"), MAIL, wall.left]] });
  }
  /** Der nächste Platz in Pfeilrichtung */
  function step(dx, dy) {
    const from = plan.spots[spots.indexOf(document.activeElement)];
    if (!from) return spots[open >= 0 ? open : wall.best()].focus({ preventScroll: true });
    const best = plan.spots.reduce((least, [x, y], i) => { const along = (x - from[0]) * dx + (y - from[1]) * dy, aside = Math.abs((x - from[0]) * dy) + Math.abs((y - from[1]) * dx), cost = along > 12 ? along + aside * 2 : Infinity; return cost < least[1] ? [i, cost] : least; }, [-1, Infinity])[0];
    if (best >= 0) spots[best].focus({ preventScroll: true });
  }
  function key(event) {
    if (busy || g.paused() || event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.("input, textarea, select, dialog")) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key], low = event.key.toLowerCase(), spell = plan.spells.find(name => name[0].toLowerCase() === low);
    const inside = [...fan.children].indexOf(document.activeElement), mine = spots.indexOf(document.activeElement);
    if (way && inside >= 0) fan.children[(inside + (way[0] + way[1] > 0 ? 1 : fan.children.length - 1)) % fan.children.length].focus({ preventScroll: true });
    else if (way) step(...way);
    else if (/^[1-4]$/.test(low)) { if (open < 0 && mine >= 0) { if (wall.tool(mine)?.shut) return touch(mine); unfold(mine); } const goal = fan.children[low - 1]; if (goal && goal.dataset.act !== "sell") reach(goal.dataset.act); else goal?.focus({ preventScroll: true }); }
    else if (low === "r") burp();
    else if (low === "w" && k > LAST) course.click();
    else if (spell) cast(spell);
    else if (event.key === "Escape" && open >= 0) fold(true);
    else return;
    event.preventDefault();
    event.stopPropagation();
  }

  // --- Ablauf ---

  function fit() {
    const wide = root.clientWidth;
    if (!wide || wide === size) return;
    size = wide;
    canvas.width = Math.round(wide * Math.min(3, devicePixelRatio || 1));
    canvas.height = Math.round(canvas.width / WIDE * HIGH);
    scale = canvas.width / WIDE;
    ctx = canvas.getContext("2d");
    sheets.clear();
    scenery();
  }
  let finish, broken, frames = 0;
  const done = new Promise((yes, no) => { finish = yes; broken = no; });
  function end(result, tell = finish) {
    if (over) return;
    over = true;
    stop.abort();
    cancelAnimationFrame(frames);
    clearTimeout(hold);
    g.hurry?.(false);
    root.remove();
    for (const one of [canvas, backdrop, ...sheets.values()]) if (one) one.width = one.height = 0;   // gibt die Pixel sofort frei
    sheets.clear();
    tell(result);
  }
  const fail = error => end(error, broken);
  function frame(now) {
    if (over) return;
    frames = requestAnimationFrame(frame);
    try {
      const dt = Math.min(.05, (now - last) / 1000 || 0);
      last = now;
      if (document.hidden) return;
      if (g.paused() && !busy) return;
      clock += dt;
      fit();
      if (!ctx) return;
      if (brisk && clock > brisk) fold();
      const pace = open < 0 || brisk ? 1 : k > LAST ? .5 : .25;   // Solange ein Fächer offen ist, wartet der Spam fast
      if (!busy) { hear([...wall.step(dt * TEMPO * pace)]); wall.events = []; }
      [shake, gulp, glad, sad, puff] = [shake - dt * 2.6, gulp - dt, glad - dt, sad - dt, puff - dt * 2].map(one => Math.max(0, one));
      if (reading && clock > reading) reading = 0;
      draw(dt);
      panel();
      if (next && clock > next) return end({ won: true, score: wall.score, stars: wall.stars, spare: Math.min(9, wall.room) });
      if (busy) return;
      if (wall.waiting) ask(wall.waiting).catch(fail);
      else if (wall.state === "lost") lost().catch(fail);
      else if (wall.state === "won") won();
    } catch (error) { fail(error); }
  }
  canvas.addEventListener("pointerdown", () => fold(), { signal: stop.signal });
  addEventListener("keydown", key, { signal: stop.signal });
  g.signal?.addEventListener("abort", () => end({ won: false, score: 0, stars: 0, spare: 0 }), { signal: stop.signal });
  stage.append(root);
  if (g.signal?.aborted) end({ won: false, score: 0, stars: 0, spare: 0 });
  else { if (g.help > 0) { spoken = 0; g.say(GIFT[Math.min(4, g.help) - 1]); } else say("start", true); frames = requestAnimationFrame(frame); }
  g.fed?.(many => { const taken = over ? 0 : wall.feed(many); if (taken) { glad = 1.2; word(MX, MY - 74, "+" + number.format(taken), { high: 34, fill: MINT, long: 1.2 }); } return taken; });   // Der echte Filter hat gefressen
  if (stage.dataset.probe) stage.probe = { wall, touch, reach, burp, cast };   // zum Prüfen von außen
  return done;
}
