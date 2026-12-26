// Klickbetrug auf dem Bildschirm: die Firma, die angebissen wird, das Regal mit Helfern und Ausbauten und alles, was dazwischenfunkt. Das Gewimmel macht clicker-crowd.js.

import { ART, BOWL, CREAM, INK, LETTER, paint, sheet } from "./art.js";
import { FLOORS, HIGH, HOME, LAST, PACTS, PERKS, PLUG, QUICK, SHOWS, SINCE, SOUP, SPELLS, STAFF, STARS, TIERS, VOWS, WIDE, Works } from "./clicker.js";
import { Crowd, FLOOR } from "./clicker-crowd.js";
import { ALL, AWAY, BROKE, BROKEN, BUILT, EFFECT, FAKES, GEAR, GIFT, GOLD, GOLDEN, LINES, MEMO, MISSED, NEWS, PACT, PARTY, PERK, PLEAS, SIGNS, TIN, TROUPE, VOW, WHITE, WOOD, count, digits, firmOf, inflate, portrait, ruleOf, short, unit } from "./clicker-firms.js";
import { el, number, plural, t } from "./core.js";
import { dice } from "./match.js";

export { sane } from "./clicker.js";
export { brief } from "./clicker-firms.js";

/** Was der Mailserver nebenan im Terminal dazu sagt */
const LOG = {
  floor: () => "* 452 4.3.1 Insufficient system storage", gold: () => "X-Spam-Level: ************", fake: () => "* 550 5.7.1 Unsubscribe failed. Welcome to Premium", letter: () => "* 554 5.6.0 Personal mail damaged",
  caught: () => "* 250 2.0.0 Letter recovered", show: () => "* 421 4.7.0 Too many connections", bankrupt: () => "* 410 Gone", fall: name => `* 221 2.0.0 "${name}" closing connection`,
};
const HAPPY = "#7fe0a8", OUCH = "#ff8fa8", TAR = "#5a4a5e", LAWN = "#7fce8a", ROAD = 420, BAR = 527;
const KEYS = "1234567890opl", CASTS = { IDLE: "i", EXPUNGE: "e", SEARCH: "f" }, AMOUNTS = [1, 10, Infinity];
const NAP = 5, CARD = 120, STORE = 2, THINK = 30, CALM = .7, END = 3.6;   // ab so vielen Sekunden zählt ein verdeckter Tab als Abwesenheit, ab so vielen gibt es dazu eine Karte, so oft wird gespeichert, so lange dauert die Bedenkzeit der Betriebsversammlung und so lange der Schluss

/** Vier Kulissen: Neustadt, Kurpark, 1978 und das Café von 1970 */
const SKY = [["#ffe9c4", "#ffd08a", "#ffc06a", TAR], ["#e2f6e6", "#b9e6c3", LAWN, "#e9d3a4"], ["#8a4a1c", "#c9762f", "#e79a45", "#4d2a12"], ["#c9efe2", "#9ccfba", "#fff6f2", "#c8435c"]];
function scenery(ctx, look, seed) {
  const [top, low, hill, floor] = SKY[look], random = dice(seed), shade = ctx.createRadialGradient(...HOME, 90, ...HOME, 430);   // hell hinter der Firma
  shade.addColorStop(0, top); shade.addColorStop(1, low); ctx.fillStyle = shade; ctx.fillRect(0, 0, WIDE, HIGH);
  if (look < 2) {
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.fillStyle = hill; ctx.globalAlpha = .4 + i * .3; ctx.moveTo(0, 600); for (let x = 0; x <= WIDE; x += 20) ctx.lineTo(x, 330 + i * 36 + Math.sin(x / (70 + i * 25) + seed + i * 2) * (30 - i * 6)); ctx.lineTo(WIDE, 600); ctx.fill(); }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 5; i++) {   // Palmen am Rand, die Firma steht in der Mitte
      const x = i % 2 ? 480 + random() * 110 : 10 + random() * 110, y = 376 + random() * 40, big = .7 + random() * .5;
      ctx.save(); ctx.translate(x, y); ctx.scale(big, big);
      paint(ctx, [["M-5 0Q4 -40 0 -76L9 -76Q14 -38 9 0Z", WOOD, INK, 4], ...["M4 -76Q-30 -104 -54 -70Q-26 -84 4 -70Z", "M4 -76Q38 -104 62 -70Q34 -84 4 -70Z", "M4 -76Q-18 -124 -46 -112Q-18 -104 2 -74Z", "M4 -76Q26 -124 54 -112Q26 -104 6 -74Z"].map(d => [d, "#5fbf7a", INK, 4])], false);
      ctx.restore();
    }
  } else for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {   // Tapete
    ctx.globalAlpha = .45; ctx.fillStyle = hill;
    if (look === 2) { for (const [r, c] of [[46, hill], [30, floor], [15, hill]]) { ctx.beginPath(); ctx.arc(50 + x * 100, 45 + y * 95, r, 0, 7); ctx.fillStyle = c; ctx.fill(); } } else if ((x + y) % 2) ctx.fillRect(x * 100, y * 95, 100, 95);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = floor; ctx.fillRect(0, ROAD, WIDE, HIGH); ctx.fillStyle = INK; ctx.fillRect(0, ROAD - 4, WIDE, 5);
  ctx.globalAlpha = .7; ctx.fillStyle = look === 1 ? WHITE : GOLD; for (let x = 10; x < WIDE; x += 66) ctx.fillRect(x, 520, 36, 5);
  ctx.globalAlpha = 1;
}
/** Ein Besuch im Betrieb, bis zwölf Firmen pleite sind oder jemand geht (dann null). Räumt am Ende alles wieder weg. */
export async function play(stage, k, g) {
  const calm = Boolean(g.calm?.matches), w = new Works({ saved: g.firm, stars: g.stars, seed: Math.floor(Math.random() * 1e9), calm }), from = Number(g.firm?.at) || 0;
  inflate(w.firm, w.runs);   // „Während du weg warst“ rechnet schon, bevor die Kulisse steht
  const { noise } = g, undo = [], on = (node, kind, handler) => { node.addEventListener(kind, handler); undo.push(() => node.removeEventListener(kind, handler)); };
  const canvas = el("canvas", { className: "clicker-field", tabIndex: 0 }), ctx = canvas.getContext("2d");
  const shelf = el("div", { className: "clicker-shelf", role: "group", "aria-label": t("Helfer kaufen") }), ups = el("div", { className: "clicker-ups", role: "group", "aria-label": t("Ausbauten") }), shop = el("div", { className: "clicker-shop" }, ups, shelf);
  const memo = el("div", { className: "clicker-memo", role: "status", hidden: true }), wall = el("div", { className: "clicker-block", role: "group", tabIndex: -1, hidden: true }), voice = el("p", { className: "clicker-voice", role: "status" }), card = el("div", { className: "clicker-card", role: "dialog", "aria-modal": "true", hidden: true });
  const spells = Object.fromEntries([["IDLE", t("Alle schaffen eine Weile doppelt so viel (Taste I)")], ["EXPUNGE", t("Ein großer Biss, der auch aufräumt (Taste E)")], ["SEARCH", t("Findet goldene Schlagzeilen (Taste F)")]].map(([name, title]) => [name, el("button", { type: "button", className: `clicker-spell clicker-${name.toLowerCase()}`, title, hidden: true, on: { click: event => { back(event); cast(name); } } }, el("span", { textContent: name }))]));
  const door = el("button", { type: "button", className: "clicker-door", hidden: true, textContent: t("Insolvenz anmelden"), on: { click: event => { back(event); broke(); } } });
  const root = el("div", { className: "clicker-root" }, canvas, shop, ...Object.values(spells), door, memo, wall, card, voice);
  g.pin?.(memo);   // Nachrichten hängen vor der Sprechblase, nicht vor den Leuten
  stage.append(root);

  // --- Bilder ---
  let scale = 1, small = 1, backdrop = null, me = firmOf(w.firm, w.runs), body = null, bitten = -1, shape = null, soon = null, sheets = new Map(), tags = new Map(), drawing = 0;
  const picture = (name, size, shapes) => { const key = name + size; if (!sheets.has(key)) sheets.set(key, sheet(size * scale, c => { c.translate(7, 7); c.scale(.86, .86); paint(c, shapes); })); return sheets.get(key); };
  const rim = dice(31), bites = Array.from({ length: 34 }, (_, i) => [i * 2.4 + rim() * .5, .62 - i * .015, 28 + rim() * 18]).sort((a, b) => Math.sin(a[0]) - Math.sin(b[0]) + (rim() - .5) * 1.2);   // oben fängt es an
  /** Die Firma mit so vielen Bissen, wie schon gefressen ist. Neu gemalt wird nur, wenn einer dazukommt */
  function house() {
    const many = Math.floor(w.done ** 1.7 * bites.length * .8), [x, y, wide, high] = shape.box;
    if (many === bitten && body) return body;
    bitten = many;
    body ??= el("canvas", { width: shape.one.width, height: shape.one.height });
    const c = body.getContext("2d"), grow = Math.min(1, (wide + high) / 480);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, body.width, body.height); c.drawImage(shape.one, 0, 0); c.scale(body.width / 300, body.height / 300);
    c.globalCompositeOperation = "destination-out";
    for (const [a, far, size] of bites.slice(0, many)) for (const [dx, dy, part] of [[0, 0, 1], [.8, .2, .55], [-.5, .7, .55], [.1, -.8, .5]]) { const r = size * grow; c.beginPath(); c.arc(x + wide * (.5 + Math.cos(a) * far) + dx * r, y + high * (.5 + Math.sin(a) * far) + dy * r, r * part, 0, 7); c.fill(); }
    c.globalCompositeOperation = "destination-in"; c.beginPath(); c.ellipse(x + wide / 2, y + high * (.5 + .4 * many / bites.length), wide * (.8 - .5 * many / bites.length), high * (.8 - .5 * many / bites.length), 0, 0, 7); c.fill();   // keine schwebenden Reste
    c.globalCompositeOperation = "source-over";
    return body;
  }
  const crowd = new Crowd({ cap: stage.clientWidth < 420 ? 640 : 1000, calm, hit: (x, y, big) => { squash = Math.min(1, squash + big * .5); if (!calm) shake = Math.min(.55, shake + big * .12); knock(big); }, ate: () => { mouth = .18; } });
  const draft = i => portrait(firmOf(i, w.runs), root, scale).catch(() => portrait({ art: SIGNS.all }, root, scale));
  /** Alles in der neuen Größe. Auf sehr kleinen Bühnen (Handy quer) wird kleine Schrift größer. */
  async function fit() {
    const { width } = root.getBoundingClientRect(), mine = ++drawing;
    if (!width) return;
    scale = width / WIDE * Math.min(2, devicePixelRatio || 1); small = Math.max(1, .56 * WIDE / width);
    canvas.width = Math.round(WIDE * scale); canvas.height = Math.round(HIGH * scale);
    root.style.setProperty("--u", width / WIDE + "px");
    sheets = new Map(); tags = new Map(); soon = null;
    crowd.fit(scale);
    for (const node of shop.querySelectorAll("span, b")) squeeze(node);
    await enter(mine);
  }
  /** Kulisse und Bild der Firma, die gerade dran ist. Die nächste wird schon einmal vorgemalt. */
  async function enter(mine = ++drawing) {
    const { firm, runs } = w, ready = soon?.key === firm + "/" + runs ? soon.made : draft(firm);
    me = firmOf(firm, runs);
    const up = inflate(firm, runs);
    dearer = firm > 8 && (up || dearer);
    canvas.setAttribute("aria-label", t("{0}: anklicken oder die Leertaste halten", me.name));
    backdrop = el("canvas", { width: canvas.width, height: canvas.height });
    const c = backdrop.getContext("2d"); c.scale(scale, scale); scenery(c, me.look, firm * 13 + 5);
    const made = await ready;
    if (mine !== drawing) return;
    shape = made; body = null; bitten = -1; crowd.wide = made.box[2]; crowd.tear(made.one, made.box);
    if (firm <= LAST) soon = { key: firm + 1 + "/" + runs, made: draft(firm + 1) };
  }

  // --- Was fliegt und leuchtet ---
  const queue = [];   // was es noch zu erklären gibt
  let words = [], clock = 0, shake = 0, squash = 0, stab = 0, mouth = 0, glad = 0, sad = 0, shown = 0, chatter = -9, told = "", memoOff = 0, breath = 0, later = null, keyed = false, numberAt = 0, heardAt = 0, boomAt = 0, pushed = null, rain = 0, slow = 16, amount = 1;
  let loot = "";   // der Buchstabe, der gerade weggetragen wird
  let proud = "", light = false, opening = false, ready = 0, opened = 0, asideAt = 0, fade = END;   // die Auflage, die gerade erfüllt wurde. Ob die Firma sich noch vorstellen muss. Seit wann eine Karte offen ist
  let dearer = false;   // eben ist alles tausendmal so teuer geworden
  let slide = 1, gone = 0, halt = 0, stored = 0, finished = false, left = false, vote = null;   // wie weit die Firma hereingerutscht ist, wie lange noch Trümmer statt Firma, wie viele Karten und Szenen offen sind
  const say = (kind, sure = false) => { if (!sure && clock - chatter < 7) return; chatter = clock; g.say(g.some(LINES[kind])); };
  /** Viele kleine Treffer klingen wie einer, höchstens zwölf je Sekunde */
  const knock = big => { if (big >= 1 && clock > boomAt) { boomAt = clock + .24; noise.boom(.35); } else if (clock > heardAt) { heardAt = clock + .085; noise.key(); } };
  const FONT = "Shrikhand, Barlow, sans-serif";
  /** Schrift, die sich oft ändert, wird gleich gemalt. Was breiter als most wäre, wird kleiner. -> Breite */
  function write(text, x, y, size, fill, side = .5, most = 580) {
    let big = size * (size < 26 ? small : 1);
    ctx.font = `${big}px ${FONT}`;
    let wide = ctx.measureText(text).width + big * .5;
    if (wide > most) { big *= most / wide; wide = most; ctx.font = `${big}px ${FONT}`; }
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(4, big * .24);
    const at = x + wide * (.5 - side); ctx.strokeText(text, at, y); ctx.fillStyle = fill; ctx.fillText(text, at, y);
    return wide;
  }
  /** Schrift, die bleibt, wird einmal gemalt und dann nur noch geschoben */
  function tag(text, size, fill, most = 580) {
    const key = text + size + fill;
    if (tags.has(key)) return tags.get(key);
    if (tags.size > 24) tags.delete(tags.keys().next().value);
    const one = el("canvas"), c = one.getContext("2d"), font = `${size}px ${FONT}`; c.font = font;
    const wide = c.measureText(text).width + size * .5, z = Math.min(1, most / wide); one.w = wide * z; one.h = size * 1.5 * z; one.width = Math.ceil(one.w * scale); one.height = Math.ceil(one.h * scale);
    c.scale(scale * z, scale * z); c.font = font; c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round"; c.strokeStyle = INK; c.lineWidth = Math.max(5, size * .24); c.strokeText(text, wide / 2, size * .75); c.fillStyle = fill; c.fillText(text, wide / 2, size * .75);
    tags.set(key, one);
    return one;
  }
  const word = (x, y, text, { size = 26, fill = CREAM, long = .8, rise = 60, stamp = false } = {}) => { words = words.filter(one => one.x !== x || one.y !== y); if (words.length > 40) words.shift(); words.push({ x, y, text, size: size * (size < 26 ? small : 1), fill, long, rise, stamp, age: 0 }); };
  const rand = (a, b) => a + Math.random() * (b - a);
  /** Name eines Ausbaus: bei Helfern die Stufe, sonst der wievielte */
  const titleOf = ({ kind, of, level }) => BUILT[kind === "staff" ? STAFF[of] : kind][level - 1] ?? ALL, effectOf = ({ kind, of }) => EFFECT[kind].replace("{0}", kind === "staff" ? GEAR[STAFF[of]][0] : ""), signOf = ({ kind, of }) => kind === "staff" ? GEAR[STAFF[of]][2] : kind === "fork" ? GEAR.fork[2] : SIGNS[kind];
  function heard(events) {
    for (const { kind, ...one } of events) {
      if (LOG[kind]) g.log?.(LOG[kind](me?.name), kind === "fall" ? "good" : "");
      if (kind === "bite") { squash = stab = 1; crowd.stab([one.x, one.y], 1 + 2 * w.grown("fork"), one.spot); if (clock > numberAt) { numberAt = clock + .26; word(one.x + rand(-95, 95), one.y - rand(30, 70), one.much > 0 ? "+" + short(one.much) : t("Haps!"), one.spot ? { size: 34, fill: GOLD } : { size: 22 }); } if (one.spot) noise.pick(); else knock(.3); }
      if (kind === "lick") { mouth = .2; if (!calm || Math.random() < .3) crowd.shoot("fork", 126, FLOOR - 92, [w.spot[0] + rand(-70, 70), w.spot[1] + rand(-20, 100)], .34, 30, 5); }
      if (kind === "gift") { crowd.gift(one.name); if (one.name === "viking") word(w.spot[0] + rand(-50, 50), w.spot[1] + rand(10, 70), t("DOSE!"), { size: 46, fill: OUCH, rise: 0, stamp: true }); else word(one.name === "cannon" ? 540 : 470, FLOOR - 96, "+" + short(one.much), { size: 24, fill: GOLD }); if (one.name !== "three") noise.boom(.4); }
      if (kind === "floor") { shake = calm ? 0 : 1; crowd.crash(16 + 80 * crowd.wild); noise.boom(.6); noise.star(Math.min(3, one.floor)); word(HOME[0], 250, one.last ? w.sale ? t("Alles muss rein!") : w.last_ ? t("Letzte Etage: ×2!") : t("Letzte Etage!") : t("Etage leer!"), { size: 46, fill: GOLD, long: 1.1 }); say(one.last ? w.sale ? "sale" : "last" : "floor", one.last && w.sale); if (one.last && !w.memo && !w.block) note(MEMO.last); }
      if (kind === "buy") hired(one);
      if (kind === "copy") word(WIDE / 2, 176, t("{0} gratis dazu", one.free), { size: 28, fill: HAPPY });
      if (kind === "build") { one.kind = one.what; noise.magic(); glad = 1; crowd.glitter(WIDE / 2, 380, 30, 1.2); aside(effectOf(one), 3, titleOf(one)); }
      if (kind === "gold") { noise.magic(); glad = 1.2; crowd.glitter(one.x, one.y, 40, 1.4); word(one.x, one.y, t("Turbo ×3!"), { size: 42, fill: GOLD, long: 1.1 }); say("gold"); }
      if (kind === "frenzy") { noise.magic(); noise.cheer(1); glad = 1.5; shake = calm ? 0 : .6; crowd.glitter(w.link[0], w.link[1], 50, 1.5); word(WIDE / 2, 230, t("Klickrausch ×2!"), { size: 52, fill: GOLD, long: 1.4, rise: 20 }); }
      if (kind === "fake") { noise.refuse(); sad = 1.2; word(one.x, one.y, t("Abo-Falle!"), { size: 38, fill: OUCH, long: 1.2 }); say("fake", true); }
      if (kind === "shred") { crowd.glitter(one.x, one.y, 24); word(one.x, one.y, t("Geschreddert"), { size: 28 }); }
      if (kind === "letter") { noise.refuse(); sad = 1.6; word(one.x, one.y - 20, t("Das war Omas Brief!"), { size: 34, fill: OUCH, long: 1.4 }); say("letter", true); }
      if (kind === "post") { noise.letter(true); glad = 1; word(WIDE / 2, 200, t("Oma hat Geld beigelegt"), { size: 32, fill: HAPPY, long: 1.3 }); say("post"); }
      if (kind === "caught") { noise.pick(); noise.magic(); glad = 1.2; g.nibble?.(w.soup); crowd.glitter(one.x, one.y, 24); word(one.x, one.y - 40, "+" + short(one.much), { size: 34, fill: HAPPY, long: 1.2 }); word(one.x, one.y - 6, t("Finderlohn!"), { size: 26, long: 1.2 }); }
      if (kind === "soup") {
        noise.burp();
        if (!one.full) { word(WIDE / 2, 400, t("Ab in die Suppe: {0} von {1}", w.soup, SOUP), { size: 28, fill: GOLD, long: 1.2 }); say("soup"); }
        else { g.nibble?.(SOUP); noise.cheer(2); glad = 2; shake = calm ? 0 : .8; crowd.glitter(WIDE / 2, 250, 70, 1.6); g.shout(t("Suppe ist fertig!"), GOLD); say("cooked", true); }
      }
      if (kind === "show") { const [title, how, , shapes] = PARTY[one.name]; noise.alarm(); shake = calm ? 0 : 1; g.shout(title, GOLD); voice.textContent = `${title} ${how}`; note(how, 4, title); later = null; picture("prop" + one.name, 92, shapes); }
      if (kind === "prop") { noise.pick(); mouth = .18; crowd.glitter(one.x, one.y, 10, .7); if (one.got % (w.show?.way === "rush" ? 5 : 1) === 0) word(one.x, one.y - 30, `${one.got}/${SHOWS[one.name][1]}`, { size: 30, fill: GOLD }); if (w.show?.way === "rush" || one.name === "calendar") sheetsOff.push({ x: one.x, y: one.y, vx: rand(-190, 190), vy: rand(-380, -200), turn: rand(-5, 5), age: 0 }); }
      if (kind === "shown") {
        const words = one.won ? PARTY[one.name][2] : MISSED.replace("{0}", one.got).replace("{1}", one.want);
        if (one.won) { noise.cheer(2); glad = 2; crowd.glitter(WIDE / 2, 250, 70, 1.6); shake = calm ? 0 : .8; word(WIDE / 2, 230, t("Alle erwischt!"), { size: 52, fill: GOLD, long: 1.6, rise: 20 }); word(WIDE / 2, 288, "+" + short(one.much), { size: 34, fill: HAPPY, long: 1.6, rise: 20 }); }
        voice.textContent = words; if (one.won || one.got) note(words, 3, PARTY[one.name][0]);
      }
      if (kind === "spawn" && one.what === "thief" && queue.includes(NEWS.soup) && memo.hidden && wall.hidden) note(queue.splice(queue.indexOf(NEWS.soup), 1)[0], 4.5, t("Gut zu wissen"));   // erklärt wird der Dieb, wenn er kommt, nicht danach
      if (kind === "spawn" && one.what !== "prop") { if (one.what === "thief") { loot = g.nibble?.(w.soup + 1) || "D"; noise.shuffle(); voice.textContent = t("Ein Praktikant klaut einen Buchstaben"); } else if (one.what === "letter") { noise.letter(false); voice.textContent = t("Omas Brief kommt, loslassen"); } else voice.textContent = one.what === "fake" ? t("Köder mit Sternchen: {0}", text(FAKES, one)) : t("Köder: {0}", text(GOLDEN, one)); }
      if (kind === "memo") { note(MEMO[one.trick].replace("{0}", GEAR[STAFF[one.who]][0]), 4); noise.letter(true); }
      if (kind === "strike") { noise.alarm(); memo.hidden = true; obstacle(one); }
      if (kind === "over") obstacle();
      if (kind === "answer") {
        if (!one.right) { noise.refuse(); sad = 1; } else noise.pick();
        if (!one.open) { word(WIDE / 2, 330, "+" + short(one.much), { size: 38, fill: one.right ? HAPPY : OUCH, long: 1.2 }); if (!one.right) word(WIDE / 2, 366, t("Dafür läuft jetzt ein Abo."), { size: 26, fill: OUCH, long: 1.4 }); canvas.focus({ preventScroll: true }); } else if (!one.right) word(WIDE / 2, 330, t("Daneben!"), { size: 38, fill: OUCH });
        obstacle();
      }
      if (kind === "cast") { obstacle(); if (one.spell === "EXPUNGE") { shake = calm ? 0 : 1; crowd.crash(60 + 40 * one.strength); noise.boom(1 + one.strength * .3); } else noise.magic(); }
      if (kind === "ready") { noise.tick(); bump(spells[one.spell]); }
      if (kind === "fall") {
        gone = calm ? .8 : 1.7; slide = 0; shake = calm ? 0 : 1; glad = 2; wall.hidden = memo.hidden = true; later = null; opening = false;
        crowd.blast(Math.min(1, .3 + one.firm / 15 + one.strength * .15)); noise.boom(1.5); noise.cheer(2);
        word(WIDE / 2, 230, t("Pleite!"), { size: 74, fill: GOLD, long: 1.6, rise: 20 }); word(WIDE / 2, 300, "+" + short(one.loot), { size: 34, fill: HAPPY, long: 1.6, rise: 20 });
        say(one.firm === LAST ? "won" : "fall", true); g.nibble?.(w.soup); finished ||= one.firm === LAST; store();
        if (one.firm === LAST && !calm) swallow();
      }
      if (kind === "pact") { noise.stamp(); glad = 1.5; const [name, what] = PACT[one.what]; word(WIDE / 2, 230, name, { size: 44, fill: GOLD, long: 1.8, rise: 20 }); note(what, 4, t("Beschlossen: {0}", name)); }
      if (kind === "bankrupt") { crowd.folk = []; crowd.blast(1); noise.boom(1.5); noise.shuffle(); g.nibble?.(0); gone = calm ? .8 : 1.7; slide = 0; say(w.vow ? "oath" : "again", true); staff(); }
      if (kind === "kept") { proud = one.what; word(WIDE / 2, 360, t("Auflage erfüllt!"), { size: 40, fill: GOLD, long: 2, rise: 20 }); noise.cheer(3); say("kept", true); }
    }
  }
  const bump = node => { if (!node) return; node.classList.remove("clicker-bought"); void node.offsetWidth; node.classList.add("clicker-bought"); };
  const text = (list, { n }) => list[n % list.length];
  /** Für jeden Kauf kommen Leute dazu, und jeder bekommt einen Auftritt. Ab zehn wird aus einer Sorte etwas Großes. */
  const staff = () => STAFF.forEach((name, i) => crowd.hire(name, w.staff[i]));
  function hired({ who, from, to }) {
    const name = STAFF[who], passed = TIERS.filter(n => from < n && to >= n).pop();
    noise.cash(); bump(tiles[who]); crowd.hire(name, to);
    if (!from) { noise.born(); note(GEAR[name][1], 4, GEAR[name][0]); }
    if (from < TIERS[0] && to >= TIERS[0]) { noise.cheer(1); note(TROUPE[name], 3.5, `${to} × ${GEAR[name][0]}`); } else if (passed) { noise.born(); aside(GEAR[name][1], 3, `${to} × ${GEAR[name][0]}`); }
  }

  // --- Regal, Rundmail, Schikanen ---
  /** Nach einem Klick mit Maus oder Finger soll die Leertaste wieder klicken und nicht noch einmal kaufen */
  const back = event => { if (event.detail > 0) canvas.focus({ preventScroll: true }); };
  const icon = (shapes, size = 96) => { const one = el("canvas", { width: size, height: size, "aria-hidden": "true" }), c = one.getContext("2d"); c.scale(size / 100, size / 100); c.translate(7, 7); c.scale(.86, .86); paint(c, shapes); return one; };
  /** Gedrückt halten kauft weiter und wird dabei schneller */
  const push = i => { buy(i); pushed = { i, at: clock + .4, fast: .3 }; }, let_go = () => { pushed = null; };
  const tiles = STAFF.map((name, i) => { let finger = false; return el("button", { type: "button", className: "clicker-buy", hidden: i === 12, disabled: true, "aria-label": t("Noch unbekannt"), on: {
    pointerdown: event => { if (!event.button) { finger = true; push(i); } }, pointerup: let_go, pointercancel: let_go, pointerleave: let_go, contextmenu: event => event.preventDefault(), click: event => { back(event); if (!finger) buy(i); finger = false; } } },
  el("canvas", { width: 96, height: 96, "aria-hidden": "true" }), el("span"), el("b", { textContent: "?" }), el("i", { hidden: true })); });
  shelf.append(...tiles);
  /** Vier Plätze für Ausbauten. Jeder bleibt, wo er ist, bis er gekauft wird. */
  const slots = Array.from({ length: 4 }, () => ({ id: "", node: el("button", { type: "button", className: "clicker-up", disabled: true, "aria-label": t("Noch kein Ausbau") }) }));
  for (const slot of slots) slot.node.addEventListener("click", event => { back(event); build(slot.id); });
  const bulk = el("button", { type: "button", className: "clicker-bulk", hidden: true, title: t("Wie viele auf einmal (Taste M)"), on: { click: event => { back(event); more(); } } }), clerk = el("button", { type: "button", className: "clicker-bulk", hidden: true, title: t("Der Prokurist kauft von allein ein (Taste K)"), on: { click: event => { back(event); toggle(); } } }, icon(SIGNS.clerk, 72), el("span"));
  ups.append(bulk, ...slots.map(({ node }) => node), clerk);
  const more = () => { if (!w.has("many")) return; amount = AMOUNTS[(AMOUNTS.indexOf(amount) + 1) % AMOUNTS.length]; noise.pick(); prices(); }, toggle = () => { if (w.runs < PERKS.clerk) return; w.auto = 1 - w.auto; noise.pick(); prices(); store(); };
  const act = work => { const good = work(); heard(w.events.splice(0)); return good; };
  function buy(i, quiet = false) {
    if (halt || !(i < w.known)) return;
    const n = amount === Infinity ? Math.max(1, w.most(i)) : amount;
    if (!w.room(i)) { if (!quiet) { noise.refuse(); note(shut(i), 4, GEAR[STAFF[i]][0]); } return; }
    if (act(() => w.buy(i, n))) { prices(); store(); return; }
    if (quiet) return;
    noise.refuse(); note(`${GEAR[STAFF[i]][1]} ${t("Fehlt noch: {0}", short(w.price(i, n) - w.money))}`, 4, GEAR[STAFF[i]][0]);
  }
  const shut = i => w.sworn("power") && PLUG.includes(STAFF[i]) ? t("Bleibt aus, laut Auflage. Der Insolvenzverwalter hat den Stecker.") : t("Voll. Mehr passen nicht ins Haus.");
  function build(id) {
    const one = w.offers.find(offer => offer.id === id);
    if (halt || !one) return;
    if (act(() => w.build(id))) { prices(); store(); return; }
    noise.refuse(); note(`${effectOf(one)}. ${t("Fehlt noch: {0}", short(one.price - w.money))}`, 4, titleOf(one));
  }
  const set = (node, key, value) => { if (node[key] !== value) node[key] = value; }, mark = (node, name, value) => { if (node.classList.contains(name) !== value) node.classList.toggle(name, value); }, name_ = (node, value) => { if (node.getAttribute("aria-label") !== value) node.setAttribute("aria-label", value); };
  /** Was auf seinem Knopf nicht ganz Platz hat, wird kleiner statt abgeschnitten */
  const squeeze = node => { if (!node) return; node.style.setProperty("--z", 1); const z = Math.min(node.clientWidth / node.scrollWidth, node.rows ? (node.clientHeight / node.scrollHeight) ** .6 : 1); if (z < 1) node.style.setProperty("--z", Math.max(.6, z * .97)); }, label = (node, value) => { if (node.textContent !== value) { node.textContent = value; squeeze(node); } };
  let known = 0, greeted = false;
  function prices() {
    const { known: now, offers } = w, first = !w.runs && !w.many && w.money >= w.price(0, 1);
    mark(tiles[0], "clicker-first", first);   // beim allerersten Mal sagt die Kachel, dass sie gemeint ist
    if (first && !greeted && clock) { greeted = true; note(t("Kostet {0} Pfand. Tipp auf die helle Kachel.", short(w.price(0, 1))), 4, GEAR[STAFF[0]][0]); }
    for (; known < now; known++) {
      const [name, what, shapes] = GEAR[STAFF[known]], tile = tiles[known], c = tile.firstChild.getContext("2d");
      tile.hidden = false; mark(shelf, "clicker-wide", known >= 12);
      c.scale(.96, .96); c.translate(7, 7); c.scale(.86, .86); paint(c, shapes); tile.disabled = false; tile.title = `${what} ${t("Taste {0}", KEYS[known].toUpperCase())}`; label(tile.children[1], name);
      if (clock && known) { bump(tile); noise.born(); later = { at: Math.max(clock + .5, memo.hidden ? 0 : memoOff + .2), words: w.room(known) ? what : shut(known), from: t("Neu im Regal: {0}", name) }; }
    }
    for (; known > now; known--) { const tile = tiles[known - 1]; tile.firstChild.width = 96; tile.disabled = true; tile.title = tile.children[1].textContent = ""; tile.children[2].textContent = "?"; tile.children[3].hidden = true; name_(tile, t("Noch unbekannt")); mark(tile, "clicker-poor", false); }   // nach einer Insolvenz
    for (let i = 0; i < now; i++) {
      const many = amount === Infinity ? Math.max(1, w.most(i)) : amount, price = w.price(i, many), n = w.staff[i], [, , cost, badge] = tiles[i].children, room = w.room(i), tag = room ? short(price) : n ? t("voll") : t("kein Strom");
      label(cost, tag); set(badge, "textContent", String(n)); set(badge, "hidden", !n);
      mark(tiles[i], "clicker-poor", w.money < price || !room); mark(tiles[i], "clicker-dull", w.dull?.who === i || w.block?.who === i);
      name_(tiles[i], room < 1 ? `${GEAR[STAFF[i]][0]}. ${shut(i)}` : t("{0}, kostet {1}, schon {2}", (many > 1 ? many + " × " : "") + GEAR[STAFF[i]][0], tag, n));
    }
    for (const slot of slots) if (slot.id && !offers.some(({ id }) => id === slot.id)) slot.id = "";
    for (const slot of slots) {
      const one = offers.find(({ id }) => slot.id ? id === slot.id : !slots.some(other => other.id === id)), { node } = slot;
      if (!one) { if (node.firstChild) { node.replaceChildren(); node.disabled = true; node.title = ""; name_(node, t("Noch kein Ausbau")); mark(node, "clicker-poor", false); } continue; }
      if (slot.id !== one.id) {
        slot.id = one.id; node.disabled = false; node.title = `${titleOf(one)}. ${effectOf(one)}`;
        node.replaceChildren(icon(signOf(one), 72), el("span", { rows: 2 }), el("b")); label(node.children[1], titleOf(one)); if (clock) bump(node);
      }
      const tag = short(one.price); label(node.lastChild, tag); name_(node, `${titleOf(one)}. ${effectOf(one)}. ${tag}`); mark(node, "clicker-poor", w.money < one.price);
    }
    SPELLS.forEach((name, i) => { const button = spells[name], rest = Math.ceil(w.ready?.[i] || 0); set(button, "hidden", !w.able(name)); set(button, "disabled", rest > 0 || Boolean(w.waiting)); if (button.rest !== rest) { button.rest = rest; button.style.setProperty("--rest", `${rest / 2.2}%`); } });
    mark(spells.IDLE, "clicker-away", w.things.some(({ kind, x }) => kind === "gold" && x > -90 && x < 230));   // zieht eine goldene Schlagzeile darüber, lässt der Knopf sie durch
    set(bulk, "hidden", !w.has("many")); set(bulk, "textContent", amount === Infinity ? t("alles") : "×" + amount);
    set(clerk, "hidden", w.runs < PERKS.clerk); set(clerk.lastChild, "textContent", w.auto ? t("an") : t("aus")); clerk.setAttribute("aria-pressed", Boolean(w.auto)); mark(clerk, "clicker-on", Boolean(w.auto));
    set(door, "hidden", !w.won || gone > 0); mark(root, "clicker-won", w.won);
  }
  function note(words, long = 4, from = t("An: alle. Cc: du (versehentlich)")) {
    if (!wall.hidden) return;   // beide stehen am selben Platz
    light = false;
    memo.replaceChildren(el("small", { textContent: from }), el("b", { textContent: words }));
    memo.hidden = false; memoOff = clock + long; breath = memoOff + 1.5;
  }
  /** Beiwerk zum Einkauf: Verdrängt nichts, was man wissen muss */
  function aside(words, long, from) { if (memo.hidden || light && (!w.auto || clock > asideAt + 1.5)) { note(words, long, from); light = true; asideAt = clock; } }   // der Prokurist kauft schneller, als jemand liest
  /** Was die Firma dazwischenschiebt, hängt da, wo sonst die Nachrichten stehen. Nichts davon hält Klicks oder Käufe auf. */
  function obstacle(news) {
    const { block } = w;
    if (news && !block) g.shout({ price: t("Preiserhöhung!") }[news.trick] || "", OUCH);
    wall.hidden = !block;
    if (!block) { wall.replaceChildren(); return; }
    const born = clock, choice = (i, words, className) => el("button", { type: "button", className, textContent: words, on: { click: event => { back(event); if (clock - born > .5 || event.detail > 0) act(() => w.answer(i)); } } });
    if (block.kind === "cookie") {
      const two = [choice(1, t("Annehmen"), "clicker-yes"), choice(0, t("ablehnen"), "clicker-no")];
      wall.replaceChildren(el("p", { textContent: t("Kekse? Es gibt sofort Geld, danach arbeitet die Hälfte für unsere 812 Partner.") }), el("div", {}, ...block.flip ? two.reverse() : two));
    }
    if (block.kind === "captcha") {
      const random = dice(block.n), others = [[ART[1], t("Pille")], [ART[3], t("Chip")], [ART[4], t("Fisch")], [ART[5], t("Paket")], [ART[6], t("Pumpe")]];
      wall.replaceChildren(el("p", { textContent: t("Ist „{0}“ ein Mensch? Tipp beide Dosen an.", GEAR[STAFF[block.who]][0]) }), el("div", { className: "clicker-six" }, ...Array.from({ length: 6 }, (_, i) => {
        const [shapes, name] = block.want.has(i) ? [TIN, t("Dose")] : others[Math.floor(random() * others.length)], one = choice(i, "", block.got.has(i) ? "clicker-done" : ""); one.append(icon(shapes)); one.setAttribute("aria-label", name); one.disabled = block.got.has(i); return one; })));
    }
    if (block.kind === "decoy") wall.replaceChildren(el("p", { textContent: t("Nur ein Knopf ist echt. Die anderen sind Werbung.") }), el("div", { className: "clicker-four" }, ...Array.from({ length: 4 }, (_, i) => { const one = choice(i, t("WEITER"), "clicker-yes"); if (i !== block.real) one.append(el("small", { textContent: t("Anzeige") })); one.disabled = block.gone.includes(i); return one; })));
    for (const button of wall.querySelectorAll("button")) squeeze(button);
    if (keyed) wall.focus({ preventScroll: true });
  }
  /** Eine Karte über dem Spiel, solange steht alles. -> welcher Knopf es war */
  /** Was sich nicht zurücknehmen lässt, soll niemand aus Versehen wählen: Klicks, die noch der Firma galten, zählen nicht, und eine gehaltene Taste auch nicht */
  const present = first => { opened = clock; ready = clock + CALM; mark(card, "clicker-early", true); card.hidden = false; card.scrollTop = 0; (first || card).focus({ preventScroll: true }); }, meant = choose => () => { if (clock >= ready) choose(); else ready = Math.min(opened + 2 * CALM, Math.max(ready, clock + CALM / 2)); };   // wer noch hämmert, muss erst kurz aufhören. So lange sind die Knöpfe blass
  card.tabIndex = -1; on(card, "keydown", event => { if (event.repeat && (event.key === " " || event.key === "Enter")) event.preventDefault(); });
  const ask = (title, body, ...buttons) => new Promise(done => {
    halt++; drop();
    const nodes = buttons.map((words, i) => el("button", { type: "button", className: i ? "clicker-no" : "clicker-yes", textContent: words, on: { click: meant(() => { halt--; card.hidden = true; card.replaceChildren(); canvas.focus({ preventScroll: true }); done(i); }) } }));
    card.setAttribute("aria-label", title);
    card.replaceChildren(el("h3", { textContent: title }), ...body, el("div", {}, ...nodes)); present(nodes[0]);
  });
  const line = words => el("p", { textContent: words });
  /** Betriebsversammlung: zwei Vereinbarungen, eine gilt. Wer sich nicht rührt, enthält sich, dann entscheidet Oma. */
  const meet = () => new Promise(done => {
    const { agenda } = w;
    if (!agenda.length || left) { done(); return; }
    halt++; drop(); noise.cheer(1);
    const until = clock + THINK, bar = el("i"), end = i => {
      halt--; vote = null; card.hidden = true; card.replaceChildren(); mark(card, "clicker-meet", false); canvas.focus({ preventScroll: true });
      act(() => w.vote(i)); store(); meet().then(done);   // wer mit einem alten Betrieb kommt, holt nach
    };
    const nodes = agenda.map((one, i) => el("button", { type: "button", className: "clicker-pact", on: { click: meant(() => end(i)) } }, icon(PACT[one][2], 96), el("b", { textContent: PACT[one][0] }), el("span", { textContent: PACT[one][1] })));
    vote = () => { const rest = until - clock; bar.style.width = `${Math.max(0, rest / THINK * 100)}%`; if (rest <= 0) { end(0); later = { at: clock + 5.2, words: t("Enthaltung zählt als Ja. Oma hat für dich abgestimmt."), from: t("Protokoll") }; } };   // erst steht da, was beschlossen wurde
    mark(card, "clicker-meet", true); card.setAttribute("aria-label", t("Betriebsversammlung"));
    card.replaceChildren(el("h3", { textContent: t("Betriebsversammlung") }), line(t("Worauf einigt ihr euch? Es gilt bis zur Insolvenz. Wer schweigt, bekommt die linke Karte.")), el("div", {}, ...nodes), el("div", { className: "clicker-clock" }, bar)); present();
  });
  async function broke() {
    if (!w.won || halt) return;
    const perk = PERK[w.runs + 1], no = await ask(t("Insolvenz anmelden?"), [line((w.runs ? BROKEN : BROKE).replace("{0}", number.format(w.runs + 2))), ...perk ? [line(perk)] : []], t("Alles weg, bitte"), t("Lieber nicht"));
    if (no || left) return;
    const vow = await oath();
    if (left) return;
    act(() => w.bankrupt(vow)); inflate(w.firm, w.runs); prices(); store();
  }
  /** Auflage für das nächste Leben, freiwillig -> ihr Name oder "" */
  const oath = () => new Promise(done => {
    const { terms } = w;
    if (!terms.length) { done(""); return; }
    halt++; drop();
    const end = what => { halt--; card.hidden = true; card.replaceChildren(); mark(card, "clicker-meet", false); canvas.focus({ preventScroll: true }); done(what); };
    const nodes = terms.map(one => el("button", { type: "button", className: "clicker-pact", on: { click: meant(() => end(one)) } }, icon(VOW[one][3], 96), el("b", { textContent: VOW[one][0] }), el("span", { textContent: VOW[one][1] }), el("em", { textContent: VOW[one][2] })));
    mark(card, "clicker-meet", true); card.setAttribute("aria-label", t("Auflage vom Insolvenzverwalter"));
    card.replaceChildren(el("h3", { textContent: t("Auflage vom Insolvenzverwalter") }), line(t("Verzicht bis zur zwölften Pleite, Lohn für immer.")), el("button", { type: "button", className: "clicker-no", textContent: t("Ohne Auflage"), on: { click: meant(() => end("")) } }), el("div", {}, ...nodes)); present();
  });
  /** Der Rahmen drosselt selbst. Sterne gibt es, sobald alle zwölf weg sind. */
  const early = from > Date.now() && from - Date.now() < 864e5 ? from : 0;   // Wer die Uhr zurückdreht, bekommt die Zeit nicht zweimal
  const store = () => { stored = clock; const firm = w.save(Math.max(Date.now(), early)); if (w.won) g.store?.(firm, w.medal); else g.store?.(firm); };
  /** So viele Sekunden ist das her. Uhr zurückgestellt oder Unsinn: null */
  const since = at => { const past = (Date.now() - at) / 1000; return at > 0 && past > 0 ? past : 0; };
  const span = seconds => seconds < 5400 ? plural(Math.max(1, Math.round(seconds / 60)), "Minute", "Minuten") : plural(Math.round(seconds / 3600), "Stunde", "Stunden");
  /** Der Betrieb hat allein weitergemacht. mails: so viel echten Spam gab es inzwischen */
  async function welcome(past, mails = 0) {
    const { time, much } = w.away(past), fed = mails ? w.feed(mails) : { all: 0, much: 0 };
    prices(); store();
    if (past < CARD && !fed.all) return;
    say("back", true); noise.cash();
    await ask(t("Während du weg warst …"), [line(g.some(AWAY)), el("p", { className: "clicker-sum", textContent: "+" + short(much + fed.much) }), line(past > time + 60 ? t("Nach {0} war Feierabend.", span(time)) : t("So viel hat der Betrieb in {0} ganz ohne dich verdient.", span(time))),
      ...fed.all ? [line(t("Darin: {0} echte Spammails aus deinem Postfach, frisch gefressen.", number.format(fed.all)))] : []], t("An die Arbeit"));
  }
  const hello = () => ask(t("Dein Betrieb"), [line(t("Klick die Firma leer und kauf Helfer, die für dich klicken. Triffst du „abmelden“, zählt der Klick dreifach.")), line(t("Zwölf Firmen, jede mit fünf Etagen. Drei Sterne gibt es unter {0} Minuten, zwei unter {1}.", QUICK[1] / 60, QUICK[0] / 60)), ...matchMedia("(pointer: coarse)").matches ? [] : [line(t("Tastatur: Leertaste klickt, Tab führt zum Laden."))], line(w.stars ? t("Deine {0} Sterne bringen für immer {1} % mehr Ertrag. Und drei alte Bekannte packen mit an:", w.stars, number.format(Math.round(w.stars * 3) / 10)) : t("Drei alte Bekannte packen mit an:")),
    el("ul", {}, ...Object.values(GIFT).map(([name, what, shapes]) => el("li", {}, icon(shapes), el("span", {}, el("b", { textContent: name }), " " + what))))], t("Betrieb eröffnen"));

  // --- Malen ---
  /** Höchstens zwei Zeilen */
  function lines(words, x, y, wide, size) {
    ctx.font = `600 ${size}px Barlow, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = INK;
    const all = words.split(" "); let cut = all.length;
    while (cut > 1 && ctx.measureText(all.slice(0, cut).join(" ")).width > wide) cut--;
    const rows = [all.slice(0, cut).join(" "), all.slice(cut).join(" ")].filter(Boolean);
    rows.forEach((row, i) => ctx.fillText(row, x, y + (i - (rows.length - 1) / 2) * size * 1.08, wide));
  }
  /** Goldene Schlagzeile mit rundem Rand oder Reinfall: gezackt, mit Sternchen und „Anzeige“ */
  function banner(one) {
    const { kind, x, y, age } = one, fake = kind === "fake";
    ctx.save(); ctx.translate(x, y + (calm ? 0 : Math.sin(age * 3) * 4)); if (!calm) ctx.rotate(Math.sin(age * (fake ? 8 : 2)) * .03);
    ctx.beginPath();
    if (fake) for (let i = 0; i <= 44; i++) { const side = i < 20 ? 0 : i < 22 ? 1 : i < 42 ? 2 : 3, z = i % 2 ? 7 : 0, [px, py] = [[-124 + i * 12.4, -38 + z], [124 - z, -34 + (i - 20) * 34], [124 - (i - 22) * 12.4, 38 - z], [-124 + z, 34 - (i - 42) * 34]][side]; ctx.lineTo(px, py); } else ctx.roundRect(-124, -36, 248, 72, 22);
    ctx.closePath(); ctx.lineJoin = "round"; ctx.strokeStyle = WHITE; ctx.lineWidth = 14; ctx.stroke(); ctx.fillStyle = fake ? "#e9dfc8" : GOLD; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();
    lines(text(fake ? FAKES : GOLDEN, one), 0, fake ? 5 : 0, 222, 23);
    if (fake) { ctx.beginPath(); ctx.roundRect(40, -54, 88, 26, 6); ctx.fillStyle = WHITE; ctx.fill(); ctx.lineWidth = 3; ctx.stroke(); lines(t("Anzeige"), 84, -40, 80, 20); }
    ctx.restore();
  }
  /** Zum Schluss bestellt das Schwarze Loch alles ab: Regal, Knöpfe, alles, was am Betrieb hing */
  let hole = false;
  function swallow() {
    hole = true; gone = fade = w.runs ? 2 : END;   // beim ersten Mal in voller Länge
    const box = root.getBoundingClientRect(), one = box.width / WIDE;
    [...Object.values(spells), ...ups.children, ...shelf.children].forEach((node, i) => {
      const { left: x, top: y, width, height } = node.getBoundingClientRect(), far = box.left + HOME[0] * one - x - width / 2, up = box.top + HOME[1] * one - y - height / 2;
      if (width) node.animate?.([{ transform: "none" }, { transform: `translate(${-far * .06}px, ${-up * .06}px) rotate(${rand(-25, 25)}deg)`, offset: .3 }, { transform: `translate(${far}px, ${up}px) rotate(${rand(250, 700)}deg) scale(0)` }], { duration: 800, delay: 900 + i * 50, easing: "ease-in", fill: "forwards" });
    });
    shop.animate?.([{ transform: "none" }, { transform: "translateY(120%)" }], { duration: 500, delay: 2200, easing: "ease-in", fill: "forwards" });
  }
  function abyss() {
    const z = 1 - gone / fade, big = z < .82 ? 190 * Math.min(1, z / .3) ** .5 * (1 + .04 * Math.sin(clock * 14)) : Math.max(0, 1 - (z - .82) / .08) * 190, [x, y] = HOME;
    if (z > .9 && hole !== "satt") { hole = "satt"; noise.burp?.(); shake = 1; crowd.glitter(x, y, 90, 1.8); word(x, y, t("Alles abbestellt!"), { size: 56, fill: GOLD, long: 1 }); }
    if (big < 1) return;
    for (let i = 0; i < 26; i++) { const turn = i * 2.4 + clock * (3 + i % 4), far = big * (1 + (1 - (clock * .9 + i * .137) % 1) * 1.6); ctx.beginPath(); ctx.arc(x + Math.cos(turn) * far, y + Math.sin(turn) * far * .8, 3 + i % 5, 0, 7); ctx.fillStyle = [GOLD, "#9a63f0", CREAM][i % 3]; ctx.fill(); }
    ctx.save(); ctx.translate(x, y); ctx.rotate(-clock * 5); ctx.drawImage(picture("abyss", 380, GEAR.hole[2]), -big, -big, big * 2, big * 2); ctx.restore();
  }
  /** Was beim Großereignis zu erwischen ist. Taucht es auf, wächst es heraus, und bevor es verschwindet, schrumpft es. */
  let sheetsOff = [];
  const FLUNG = new Set(Object.keys(SHOWS).filter(name => SHOWS[name][0] === "fall"));
  function prop({ name, x, y, vx, age, life }) {
    const grow = calm ? 1 : Math.min(1, age * 6, Math.max(0, life - age) * 4 + .2);
    ctx.save(); ctx.translate(x, y + (vx && !calm && !FLUNG.has(name) ? -Math.abs(Math.sin(age * 9)) * 14 : 0)); ctx.scale(grow, grow);
    if (!calm) ctx.rotate(FLUNG.has(name) ? age * Math.sign(vx) * 3 : Math.sin(age * (vx ? 9 : 26)) * .12);
    ctx.beginPath(); ctx.arc(0, 0, 50, 0, 7); ctx.fillStyle = "#ffffffd0"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 10; ctx.stroke(); ctx.strokeStyle = GOLD; ctx.lineWidth = 5; ctx.stroke(); ctx.drawImage(picture("prop" + name, 92, PARTY[name][3]), -39, -39, 78, 78); ctx.restore();
  }
  /** Der wandernde Link. Wer ihn trifft, sieht ihn leuchten */
  function link() {
    const [x, y] = w.link, word = t("abmelden"), hit = (w.held || w.coast > 0) && w.onLink;
    ctx.font = "600 27px Barlow, sans-serif"; const wide = ctx.measureText(word).width + 30;
    if (hit) { ctx.beginPath(); ctx.arc(x, y, 60 + (calm ? 0 : Math.sin(clock * 20) * 4), 0, 7); ctx.strokeStyle = WHITE; ctx.lineWidth = 11; ctx.stroke(); ctx.strokeStyle = GOLD; ctx.lineWidth = 6; ctx.stroke(); }
    ctx.beginPath(); ctx.roundRect(x - wide / 2, y - 20, wide, 40, 20); ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.stroke(); ctx.fillStyle = hit ? GOLD : WHITE; ctx.fill();
    ctx.fillStyle = "#1f4fc4"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(word, x, y - 1); ctx.fillRect(x - wide / 2 + 15, y + 12, wide - 30, 2.5);
  }
  /** Was gerade gilt, steht in einer ruhigen Zeile über dem Regal */
  function status() {
    if (w.show) return [`${PARTY[w.show.name][0]} ${w.show.got}/${w.show.want}, ${t("noch {0} s", Math.max(0, Math.ceil(w.show.until - w.clock)))}`, GOLD];
    if (w.leak > 0) return [t("Abo-Falle: Die Hälfte geht an die Firma"), OUCH];
    if (w.turbo > 0) return [t("Turbo: alles zählt dreifach"), GOLD];
    if (w.frenzy > 0) return [t("Klickrausch: alles doppelt, noch {0} s", Math.ceil(w.frenzy)), GOLD];
    if (w.idle > 0) return [t("IDLE: alle schaffen doppelt so viel, noch {0} s", Math.ceil(w.idle)), HAPPY];
    if (w.block?.who !== undefined) return [t("{0} hängt im Captcha", GEAR[STAFF[w.block.who]][0]), OUCH];
    if (w.dull) return [t("{0} arbeitet nur halb", GEAR[STAFF[w.dull.who]][0]), OUCH];
    const { rules } = w, rule = rules[Math.floor(clock / 5) % rules.length];
    if (!rule) return null;
    if (rule === "week") return [t("Heute dran: {0} schafft viermal so viel", GEAR[STAFF[w.today]][0]), CREAM];
    if (rule === "course" || rule === "sale") { const now = w.course; return [`${ruleOf(rule)} ×${number.format(Math.round(now * 100) / 100)}`, now < .85 ? HAPPY : now > 1.2 ? OUCH : CREAM]; }
    return [ruleOf(rule), CREAM];
  }
  /** Was die Firma in ihrer Not hochhält */
  function plea(x, y) {
    const words = PLEAS.findLast(([part]) => w.done >= part)?.[1];
    if (!words || w.won) return;
    ctx.font = `600 ${22 * small}px Barlow, sans-serif`; const wide = Math.min(280, ctx.measureText(words).width + 26), high = 38 * Math.min(1.3, small);
    ctx.save(); ctx.translate(x, y - 148); if (!calm) ctx.rotate(Math.sin(clock * 5) * .04 * (1 + w.done));
    ctx.fillStyle = WOOD; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.fillRect(-4, 0, 8, 46); ctx.strokeRect(-4, 0, 8, 46);
    ctx.beginPath(); ctx.roundRect(-wide / 2, -high / 2, wide, high, 5); ctx.fillStyle = WHITE; ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = INK; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(words, 0, 1, wide - 12); ctx.restore();
  }
  /** Rennt mit einem Buchstaben aus dem Titel zu Oma */
  function thief({ x, y, vx, age }) {
    const hop = calm ? 0 : Math.abs(Math.sin(age * 11)) * 12, mark = tag(loot, 66, GOLD);
    ctx.save(); ctx.translate(x, y - hop);
    ctx.beginPath(); ctx.arc(0, -14, 58, 0, 7); ctx.fillStyle = "#ffffffaa"; ctx.fill();
    ctx.drawImage(mark, -mark.w / 2, -mark.h - 4, mark.w, mark.h);
    ctx.scale(vx > 0 ? 1 : -1, 1); ctx.drawImage(picture("thief", 64, GEAR.intern[2]), -32, -20, 64, 64); ctx.restore();
  }
  function draw(dt) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backdrop, 0, 0);
    const jolt = calm ? 0 : shake * 11, [x, y] = w.spot, wobble = calm ? 0 : Math.sin(clock * 13) * .028 * crowd.wild + (w.floor % 2 ? .02 : -.02) * Math.min(1, w.floor), press = calm ? 0 : squash * .045, away = calm ? 0 : (1 - slide) ** 3 * 560;
    ctx.setTransform(scale, 0, 0, scale, rand(-.5, .5) * jolt * scale, rand(-.5, .5) * jolt * scale);
    if (w.turbo > 0) { const glow = ctx.createRadialGradient(x, y, 60, x, y, 230); glow.addColorStop(0, "#ffd21fcc"); glow.addColorStop(1, "#ffd21f00"); ctx.fillStyle = glow; ctx.fillRect(x - 230, y - 230, 460, 460); }
    crowd.back(ctx);
    if (!gone) {
      ctx.fillStyle = "#3b0a1833"; ctx.beginPath(); ctx.ellipse(x + away, y + 146, 130, 18, 0, 0, 7); ctx.fill();
      if (shape) { plea(x + away, y); ctx.save(); ctx.translate(x + away, y + 150); ctx.rotate(wobble); ctx.scale(1 + press, 1 - press); ctx.drawImage(house(), -150, -300, 300, 300); ctx.restore(); }
    }
    const mood = sad > 0 ? "sad" : glad > 0 ? "glad" : mouth > 0 ? "open" : "calm", chew = calm || mouth <= 0 ? 0 : Math.sin(clock * 24) * .04;
    ctx.save(); ctx.translate(84, FLOOR + 6); ctx.scale(1 + chew, 1 - chew); ctx.drawImage(g.face(mood), -84, -168, 168, 168); ctx.restore();
    crowd.front(ctx);
    words = words.filter(one => (one.age += dt) < one.long);
    if (hole && gone > 0) abyss();
    for (const one of words) {
      const z = one.age / one.long, grow = calm ? 1 : .6 + .4 * Math.min(1, one.age * 9), py = one.y - one.rise * z;
      ctx.globalAlpha = Math.min(1, (1 - z) * 3);
      if (/\d/.test(one.text)) { ctx.font = `${one.size}px ${FONT}`; const half = ctx.measureText(one.text).width / 2 + 8; write(one.text, Math.max(half, Math.min(WIDE - half, one.x)), py, one.size * grow, one.fill); continue; }
      const mark = tag(one.text, one.size, one.fill), wide = mark.w * grow, high = mark.h * grow;
      if (one.stamp) { ctx.save(); ctx.translate(one.x, py); ctx.rotate(-.16); ctx.beginPath(); ctx.roundRect(-wide / 2 - 10, -high / 2, wide + 20, high, 10); ctx.strokeStyle = INK; ctx.lineWidth = 11; ctx.stroke(); ctx.strokeStyle = one.fill; ctx.lineWidth = 6; ctx.stroke(); ctx.drawImage(mark, -wide / 2, -high / 2, wide, high); ctx.restore(); continue; }
      ctx.drawImage(mark, Math.max(0, Math.min(WIDE - wide, one.x - wide / 2)), py - high / 2, wide, high);
    }
    ctx.globalAlpha = 1;
    // Ab hier liegt alles vorn, was man treffen oder lesen soll
    if (!gone && slide > .9 && !w.sworn("hands")) link();
    for (const one of w.things) {
      if (one.kind === "prop") { prop(one); continue; }
      if (one.kind === "thief") { thief(one); continue; }
      if (one.kind !== "letter") { banner(one); continue; }
      ctx.save(); ctx.translate(one.x, one.y + (calm ? 0 : Math.sin(one.age * 4) * 7)); if (!calm) ctx.rotate(Math.sin(one.age * 5) * .12); ctx.beginPath(); ctx.arc(0, 0, 56, 0, 7); ctx.fillStyle = "#ffffffaa"; ctx.fill(); ctx.drawImage(picture("letter", 96, LETTER), -48, -48, 96, 96); ctx.restore();
    }
    sheetsOff = sheetsOff.filter(one => (one.age += dt) < 1.4).slice(-24);
    for (const one of sheetsOff) { one.x += one.vx * dt; one.y += one.vy * dt; one.vy += 700 * dt; ctx.save(); ctx.translate(one.x, one.y); if (!calm) ctx.rotate(one.age * one.turn); ctx.globalAlpha = Math.min(1, (1.4 - one.age) * 3); ctx.drawImage(picture("propcalendar", 92, PARTY.calendar[3]), -23, -23, 46, 46); ctx.restore(); }
    const [px, py] = w.point;
    if (stab > 0 || w.held) { ctx.save(); ctx.translate(px + 30, py + 36 - (calm ? 0 : stab * 14)); ctx.rotate(-.5); ctx.drawImage(picture("fork", 74, GEAR.fork[2]), -37, 0, 74, 74); ctx.restore(); }
    if (keyed && !w.at) { ctx.beginPath(); ctx.arc(px, py, 22, 0, 7); ctx.moveTo(px - 32, py); ctx.lineTo(px + 32, py); ctx.moveTo(px, py - 32); ctx.lineTo(px, py + 32); ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = CREAM; ctx.lineWidth = 3; ctx.stroke(); }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const wide = write(digits(w.money), 4, 30, 46, GOLD, 0, 260);
    write(unit(w.money), wide, 21, 22, CREAM, 0, 500 - wide); write(t("+{0} je Sekunde", short(w.flow * w.boost)), wide, 47, 20, CREAM, 0, 500 - wide);
    const { floor } = w, part = w.done * FLOORS - floor, one = 236 / FLOORS;
    for (let i = 0; i < FLOORS; i++) {   // jede Etage ein Stück Leben, von rechts nach links leer
      const full = w.won ? 0 : Math.max(0, Math.min(1, FLOORS - i - floor - part));
      ctx.beginPath(); ctx.roundRect(10 + i * one, 68, one - 4, 15, 4); ctx.fillStyle = INK; ctx.fill();
      if (full) { ctx.beginPath(); ctx.roundRect(12 + i * one, 70, (one - 8) * full, 11, 3); ctx.fillStyle = floor === FLOORS - 1 ? OUCH : GOLD; ctx.fill(); }
    }
    write(w.won ? me.name : t("{0}, Etage {1}/{2}", me.name, floor + 1, FLOORS), 250, 75, 22, CREAM, 0, 266);
    ctx.beginPath(); ctx.arc(558, 42, 36, 0, 7); ctx.fillStyle = INK; ctx.fill(); ctx.beginPath(); ctx.arc(558, 42, 31, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, (w.firm - 1 + w.done) / LAST)); ctx.strokeStyle = GOLD; ctx.lineWidth = 6; ctx.stroke();
    if (w.won) write("✓", 558, 43, 22, WHITE, .5, 54); else { write(t("Firma"), 558, 29, 13, CREAM, .5, 44); write(`${w.firm}/${LAST}`, 558, 47, 22, WHITE, .5, 52); }
    w.pact.forEach((one, i) => { if (one) { const name = PACTS[one - 1]; ctx.drawImage(picture("pact" + name, 40, PACT[name][2]), 562, 124 + i * 36, 30, 30); } });
    if (w.soup) { ctx.drawImage(picture("bowl", 40, BOWL), 562, 232, 30, 30); write(String(w.soup), 577, 266, 17, CREAM); }
    if (w.vow && !w.won) { ctx.drawImage(picture("vow" + VOWS[w.vow - 1], 48, VOW[VOWS[w.vow - 1]][3]), 556, 286, 40, 40); write("§", 577, 340, 22, GOLD); }   // die Auflage
    if (w.mails) { ctx.drawImage(picture("tin", 34, [["M20 20H80V84H20Z", GOLD], ...TIN.slice(1)]), 562, 84, 34, 34); write(count(w.mails), 562, 102, 20, GOLD, 1, 90); }
    const now = !gone && slide > .9 && status();
    if (now) { ctx.fillStyle = "#3b0a18dd"; ctx.fillRect(0, BAR - 15, WIDE, 30); const size = Math.min(26, 19 * small); ctx.font = `600 ${size}px Barlow, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = now[1]; ctx.fillText(now[0], WIDE / 2, BAR + 1, WIDE - 16); }
  }
  function show() {
    const rest = Math.max(0, LAST + 1 - w.firm), limit = QUICK.findLast(seconds => w.time < seconds) || 0, mins = Math.ceil((limit - w.time) / 60), stars = Array(w.medal).fill(SIGNS.all);
    const now = { count: rest, score: w.score, time: w.time, bar: STARS, aims: [[t("Sterne"), stars, w.won ? 0 : w.medal, w.won ? "✓" : limit ? t("noch {0} min", mins) : t("sicher")]] }, key = [Math.floor(w.time), w.medal, rest].join();
    if (key !== told) { told = key; g.show(now); }
    noise.mood(w.won ? 0 : w.done * .6);   // je näher die Pleite, desto wilder die Kapelle
  }

  // --- Bedienung ---
  const hands = new Map(), place = event => { const box = canvas.getBoundingClientRect(); return [(event.clientX - box.left) / box.width * WIDE, (event.clientY - box.top) / box.width * WIDE]; };
  /** Der älteste Finger zielt. Ein zweiter schnappt nur kurz zu und verstellt nichts. */
  const point = () => { const [first] = hands.values(); if (first) w.at = first; w.hold(hands.size > 0); };
  on(canvas, "pointerdown", event => {
    if (event.button || halt) return;
    event.preventDefault(); canvas.focus({ preventScroll: true }); canvas.setPointerCapture?.(event.pointerId); noise.open(); keyed = false;
    w.at = place(event); if (!act(() => w.press()) && w.sworn("hands") && !w.show) { if (memo.hidden) note(t("Finger weg, laut Auflage. Dieter kommt zurecht."), 3, VOW.hands[0]); else word(...w.at, VOW.hands[0], { size: 26, fill: OUCH }); } hands.set(event.pointerId, w.at); point();
  });
  on(canvas, "pointermove", event => { if (hands.has(event.pointerId)) { hands.set(event.pointerId, place(event)); point(); } });
  for (const kind of ["pointerup", "pointercancel"]) on(canvas, kind, event => { hands.delete(event.pointerId); point(); });
  on(canvas, "contextmenu", event => event.preventDefault());
  const drop = () => { hands.clear(); let_go(); w.held = false; w.coast = 0; }, arrows = new Set();
  on(globalThis, "blur", () => { let_go(); w.held = false; arrows.clear(); });   // liegt der Finger noch, geht es bei der nächsten Bewegung weiter
  on(globalThis, "keydown", event => {
    const { key, target } = event, button = target?.closest?.("button"), n = KEYS.indexOf(key.toLowerCase());
    if (event.ctrlKey || event.metaKey || event.altKey || w.waiting || halt || g.paused() || /^(input|textarea|select)$/i.test(target?.tagName || "") || button && !root.contains(button)) return;
    if (key === " " || key === "Enter") {
      keyed = true;
      if (!button || event.repeat) event.preventDefault();
      if (button || event.repeat) return;
      noise.open(); w.at = null; act(() => w.press()); w.hold(true); return;
    }
    if (/^Arrow/.test(key) && !(button && wall.contains(button))) { arrows.add(key); keyed = true; event.preventDefault(); return; }
    if (!event.repeat) {
      const low = key.toLowerCase(), spell = SPELLS.find(name => CASTS[name] === low), cheap = slots.filter(({ id }) => id).map(({ id, node }) => [node.classList.contains("clicker-poor"), id]).sort((a, b) => a[0] - b[0])[0];
      if (key.length === 1 && n >= 0 && n < w.known) push(n);
      else if (low === "a" && cheap) build(cheap[1]);
      else if (low === "s") act(() => w.snatch());
      else if (low === "m") more();
      else if (low === "k") toggle();
      else if (spell && w.able(spell)) cast(spell);
      else return;
    }
    event.preventDefault();
  });
  on(globalThis, "keyup", event => { arrows.delete(event.key); if (event.key === " " || event.key === "Enter") w.hold(hands.size > 0); if (KEYS.includes(event.key.toLowerCase())) let_go(); });
  async function cast(name) {
    if (halt || !w.cast(name)) return;
    drop(); prices();
    const strength = await Promise.resolve(g.spell(name)).catch(() => 0);
    if (left) return;
    if (w.waiting === name) act(() => w.release(strength ?? 0));
    canvas.focus({ preventScroll: true });
  }

  // --- Ablauf ---
  const watch = globalThis.ResizeObserver && new globalThis.ResizeObserver(fit);
  if (watch) watch.observe(root); else fit();
  staff(); prices(); show(); canvas.focus({ preventScroll: true });
  let frame = 0, mails = 0, busy = false;
  on(globalThis, "pagehide", () => store());
  const done = await new Promise(resolve => {
    if (g.signal) on(g.signal, "abort", () => { store(); resolve(false); });
    if (g.signal?.aborted) { resolve(false); return; }
    /** Vor jeder Firma eine Szene, falls es eine gibt, und jede nur einmal je Betrieb */
    const scene = async () => {
      if (w.scene >= w.firm || w.won) return;
      w.scene = w.firm; store(); halt++; drop();
      await Promise.resolve(g.scene?.(w.firm)).catch(() => {}); halt--;
      if (!left) canvas.focus({ preventScroll: true });
    };
    /** Eine neue Firma stellt sich vor, und was es ab ihr gibt */
    const introduce = () => {
      const fresh = w.runs ? [] : Object.keys(NEWS).filter(key => SINCE[key] === w.firm).map(key => NEWS[key]);
      if (memo.hidden) note(me.how, 4, me.name); else opening = true;   // erst steht da, was beschlossen wurde
      if (w.runs === 1 && w.firm === 1) fresh.push(t("Der Prokurist kauft jetzt von allein ein. Der Knopf mit seinem Gesicht schickt ihn in die Pause."));
      queue.push(...fresh);
      if (dearer) { dearer = false; noise.cash(); word(WIDE / 2, 300, t("Inflation!"), { size: 64, fill: GOLD, long: 2, rise: 20 }); word(WIDE / 2, 356, t("Alles mal tausend!"), { size: 34, fill: CREAM, long: 2, rise: 20 }); say("rise", true); }
      if (w.sale) { queue.push(t("Räumungsverkauf im Hintern! Schlagzeilen im Dutzend, und auf jeder Etage ist etwas los.")); }
    };
    const feed = n => {
      const { took, much } = w.feed(n);
      if (!took) return;
      noise.growl(); glad = 1.4; crowd.treat(Math.min(6, took)); word(WIDE / 2, 150, t("Echter Spam ×{0}: +{1}", took, short(much)), { size: 32, fill: HAPPY, long: 2 }); say("fed", true); prices();
    };
    const open = async () => {
      busy = true;
      await 0;   // was der Rahmen gesammelt hat, kommt gleich nach dem Anmelden
      if (early - Date.now() > 6e5) g.say(t("Deine Uhr läuft rückwärts. Bei Oma ist das seit 1978 so."));
      if (from || w.sum) await welcome(since(from), mails); else { await scene(); if (!left) await hello(); if (!left) say("start", true); if (mails) feed(mails); }
      mails = 0; if (!left) await scene();
      await meet();
      if (left) return;
      busy = false; if (g.bust && w.won) broke(); else if (!w.sum || w.won) introduce();   // danach stellt sich nur noch das Gericht vor
    };
    open();
    g.nibble?.(w.soup);
    g.fed?.(n => { if (busy || halt) mails += n; else feed(n); return 0; });   // erst jetzt: Was schon wartet, gehört auf die Karte „Während du weg warst“
    let last = 0, seen = Date.now(), owed = 0;
    const tick = now => {
      const past = now - last, dt = Math.min(.05, past / 1000 || 0), gap = since(seen); last = now; seen = Date.now();
      frame = requestAnimationFrame(tick);
      // Der Tab war verdeckt oder das Gerät hat geschlafen: Das zählt wie weggegangen
      // Liegt eine Karte oder ein Minispiel darüber, wird es danach verbucht. Ein offener Dialog zählt auch als Abwesenheit.
      const still = g.paused() || globalThis.document?.hidden;
      if (gap > NAP || still) owed += gap;
      if (owed && !still && !halt && !w.waiting && !busy) { const past = owed; owed = 0; if (past > NAP) { busy = true; welcome(past, mails).then(() => { busy = false; }); mails = 0; } else w.away(past); }
      if (still) return;
      // Wird es zäh, wird es weniger. Läuft es wieder, darf es wieder mehr werden.
      if (past < 200) slow += (past - slow) * .05;
      crowd.quality = Math.max(.2, Math.min(1, crowd.quality + (slow > 20 ? -.35 : .08) * dt));
      clock += dt;
      for (const key of arrows) { const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key] || [0, 0]; w.steer(x * 170 * dt, y * 170 * dt); }
      if (!halt && !gone) heard(w.step(dt));
      vote?.(); if (!card.hidden) mark(card, "clicker-early", clock < ready);
      // Wie wild es zugeht, hängt an den Käufen. Bei achthundert Helfern ist es völlig durchgedreht.
      const wild = Math.min(1, (Math.log10(1 + w.many) / 2.9) ** 3), last_ = !gone && !w.won && w.floor === FLOORS - 1;
      crowd.step(dt, { spot: w.spot, wild, heap: gone ? 0 : (.12 + .88 * wild) * (.4 + .6 * w.done), still: false, asleep: false, last: last_ && w.firm > 2 || w.boss && w.firm === LAST && !gone, gold: Math.min(12, Math.ceil(Math.sqrt(w.mails) / 3)) });
      if (pushed && clock > pushed.at && !halt) { pushed.fast = Math.max(.07, pushed.fast * .88); pushed.at = clock + pushed.fast; buy(pushed.i, true); }
      if (wild > .25 && !gone && (rain += dt * wild * (calm ? 2 : 14)) > 1) { rain = 0; word(rand(140, 560), rand(180, 400), "+" + short(w.flow * rand(.04, .3)), { size: g.some([18, 22, 26, 32]), fill: g.some([CREAM, GOLD, HAPPY]), rise: -70, long: .9 }); }   // Zahlenregen
      shake = Math.max(0, shake - dt * 3); squash = Math.max(0, squash - dt * 9); stab = Math.max(0, stab - dt * 8); mouth = Math.max(0, mouth - dt); glad = Math.max(0, glad - dt); sad = Math.max(0, sad - dt);
      if (!memo.hidden && clock > memoOff) memo.hidden = true;
      if (memo.hidden && wall.hidden && !gone && !halt && !w.memo && clock > breath) { if (later && clock > later.at) { note(later.words, 4, later.from); later = null; } else if (!later && opening) { opening = false; note(me.how, 4, me.name); } else if (!later && queue.length) note(queue.shift(), 4.5, t("Gut zu wissen")); }
      if (gone > 0) { gone -= dt; if (gone <= 0) { gone = 0; if (finished) { resolve(true); return; } slide = 0; enter(); staff(); obstacle(); busy = true; scene().then(meet).then(() => { busy = false; if (!left) introduce(); }); } } else if (!halt) slide = Math.min(1, slide + dt * 1.4);
      if (mails && !busy && !halt) { feed(mails); mails = 0; }
      if (backdrop) draw(dt);
      if (clock - shown > .1) { shown = clock; prices(); show(); }
      if (clock - stored > STORE && !busy) store();
      if (w.waiting === "finale" && !busy && !halt) { busy = true; drop(); Promise.resolve(w.runs ? 1 : g.finale()).catch(() => 1).then(strength => { busy = false; if (!left) act(() => w.finish(strength ?? 1)); }); }
    };
    frame = requestAnimationFrame(tick);
  });
  left = true;
  cancelAnimationFrame(frame); if (done) { show(); store(); }
  watch?.disconnect(); for (const off of undo) off(); g.nibble?.(0); drawing++; root.remove(); memo.remove(); sheets.clear(); tags.clear(); soon = null;
  if (!done) return null;
  const minutes = Math.round(w.time / 60);
  return { won: true, stars: w.medal, score: w.score, lines: [t("Zwölf Firmen in {0} Minuten, mit {1} Helfern auf der Lohnliste.", number.format(minutes), number.format(w.many)), t("Macht zusammen {0} {1}. Der Automat nimmt nur einzeln an.", digits(w.sum), unit(w.sum)), proud ? `${t("Auflage „{0}“ erfüllt, das sind {1} von {2}.", VOW[proud][0], VOWS.filter(name => w.did(name)).length, VOWS.length)} ${VOW[proud][2]}` : w.runs ? t("Insolvenzen bisher: {0}. Das Gericht grüßt mit Vornamen.", number.format(w.runs)) : t("Wer jetzt weitermacht, kann Insolvenz anmelden und noch einmal schneller pleitegehen lassen.")] };
}
