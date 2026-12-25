// Klickbetrug auf dem Bildschirm: die Firma, die angebissen wird, das Regal mit den Helfern und alles, was dazwischenfunkt. Das Gewimmel macht clicker-crowd.js.

import { ART, CREAM, INK, LETTER, paint, sheet } from "./art.js";
import { Firm, HIGH, HOME, PACE, WIDE } from "./clicker.js";
import { Crowd, FLOOR } from "./clicker-crowd.js";
import { FAKES, GEAR, GOLD, GOLDEN, GREEN, LINES, MEMO, MINT, RED, SONG, TIN, WHITE, WHY, WOOD, digits, firmOf, portrait, short, unit } from "./clicker-firms.js";
import { el, number, t } from "./core.js";
import { dice } from "./match.js";

export { brief } from "./clicker-firms.js";
const HAPPY = "#7fe0a8", OUCH = "#ff8fa8", TAR = "#5a4a5e", LAWN = "#7fce8a", ROAD = 480;

/** Vier Kulissen: Neustadt, Kurpark, 1978 und das Café von 1970 */
const SKY = [["#ffe9c4", "#ffd08a", "#ffc06a", TAR], ["#e2f6e6", "#b9e6c3", LAWN, "#e9d3a4"], ["#8a4a1c", "#c9762f", "#e79a45", "#4d2a12"], ["#c9efe2", "#9ccfba", "#fff6f2", "#c8435c"]];
function scenery(ctx, look, seed) {
  const [top, low, hill, floor] = SKY[look], random = dice(seed), shade = ctx.createRadialGradient(...HOME, 90, ...HOME, 430);   // hell hinter der Firma
  shade.addColorStop(0, top); shade.addColorStop(1, low); ctx.fillStyle = shade; ctx.fillRect(0, 0, WIDE, HIGH);
  if (look < 2) {
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.fillStyle = hill; ctx.globalAlpha = .4 + i * .3; ctx.moveTo(0, 600); for (let x = 0; x <= WIDE; x += 20) ctx.lineTo(x, 380 + i * 42 + Math.sin(x / (70 + i * 25) + seed + i * 2) * (30 - i * 6)); ctx.lineTo(WIDE, 600); ctx.fill(); }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 5; i++) {   // Palmen am Rand, die Firma steht in der Mitte
      const x = i % 2 ? 480 + random() * 110 : 10 + random() * 110, y = 440 + random() * 46, big = .7 + random() * .5;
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
  ctx.globalAlpha = .7; ctx.fillStyle = look === 1 ? WHITE : GOLD; for (let x = 10; x < WIDE; x += 66) ctx.fillRect(x, 560, 36, 5);
  ctx.globalAlpha = 1;
}
/** Wie wild es höchstens wird: Am Anfang des Kapitels klein, ab Level 24 heftig, am Ende völlig durchgedreht */
const madness = (k, hard) => hard ? 1 : k > 36 ? Math.min(1, .6 + (k - 36) * .05) : k < 24 ? .16 + k / 24 * .66 : .82 + (k - 24) / 12 * .18;

/** Eine Runde. Räumt am Ende alles wieder weg. */
export async function play(stage, k, g) {
  const calm = Boolean(g.calm?.matches), hard = Boolean(g.hard), firm = new Firm(k, { seed: Math.floor(Math.random() * 1e9), hard, help: g.help || 0, extra: g.extra ? 10 : 0, calm }), me = firmOf(k, hard);
  const { noise } = g, { plan } = firm, undo = [], on = (node, kind, handler) => { node.addEventListener(kind, handler); undo.push(() => node.removeEventListener(kind, handler)); }, most = madness(k, hard);
  const canvas = el("canvas", { className: "clicker-field", tabIndex: 0, "aria-label": t("{0}: anklicken oder die Leertaste halten", me.name) }), ctx = canvas.getContext("2d");
  const shop = el("div", { className: "clicker-shop", role: "group", "aria-label": t("Helfer kaufen") }), memo = el("div", { className: "clicker-memo", role: "status", hidden: true }), wall = el("div", { className: "clicker-block", role: "group", hidden: true }), voice = el("p", { className: "clicker-voice", role: "status" });
  const spells = Object.fromEntries([["EXPUNGE", t("Ein großer Biss, der auch aufräumt (Taste E)")], ["IDLE", t("Klickt eine Weile von selbst (Taste I)")]].filter(([name]) => plan.has(name)).map(([name, title]) => [name, el("button", { type: "button", className: `clicker-spell clicker-${name.toLowerCase()}`, textContent: name, title, on: { click: event => { back(event); cast(name); } } })]));
  const door = el("button", { type: "button", className: "clicker-door", hidden: true, on: { click: event => { back(event); pay(); } } });
  const root = el("div", { className: "clicker-root" }, canvas, shop, ...Object.values(spells), door, memo, wall, voice);
  stage.append(root);

  // --- Bilder ---
  let scale = 1, backdrop = null, body = null, eaten = -1, shape = null, sheets = new Map(), tags = new Map(), drawing = 0;
  const picture = (name, size, shapes) => { const key = name + size; if (!sheets.has(key)) sheets.set(key, sheet(size * scale, c => { c.translate(7, 7); c.scale(.86, .86); paint(c, shapes); })); return sheets.get(key); };
  const rim = dice(k * 31 + 7), bites = Array.from({ length: 34 }, (_, i) => [i * 2.4 + rim() * .5, .62 - i * .015, 28 + rim() * 18]).sort((a, b) => Math.sin(a[0]) - Math.sin(b[0]) + (rim() - .5) * 1.2);   // oben fängt es an
  /** Die Firma mit so vielen Bissen, wie schon gefressen ist. Neu gemalt wird nur, wenn einer dazukommt */
  function house() {
    const many = Math.floor(firm.done ** 1.7 * bites.length * .8), [left, top, w, h] = shape.box;
    if (many === eaten && body) return body;
    eaten = many;
    body ??= el("canvas", { width: shape.one.width, height: shape.one.height });
    const c = body.getContext("2d"), grow = Math.min(1, (w + h) / 480);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, body.width, body.height); c.drawImage(shape.one, 0, 0); c.scale(body.width / 300, body.height / 300);
    c.globalCompositeOperation = "destination-out";
    for (const [a, far, size] of bites.slice(0, many)) for (const [dx, dy, part] of [[0, 0, 1], [.8, .2, .55], [-.5, .7, .55], [.1, -.8, .5]]) { const r = size * grow; c.beginPath(); c.arc(left + w * (.5 + Math.cos(a) * far) + dx * r, top + h * (.5 + Math.sin(a) * far) + dy * r, r * part, 0, 7); c.fill(); }
    c.globalCompositeOperation = "destination-in"; c.beginPath(); c.ellipse(left + w / 2, top + h * (.5 + .4 * many / bites.length), w * (.8 - .5 * many / bites.length), h * (.8 - .5 * many / bites.length), 0, 0, 7); c.fill();   // keine schwebenden Reste
    c.globalCompositeOperation = "source-over";
    return body;
  }
  const crowd = new Crowd({ cap: stage.clientWidth < 420 ? 640 : 1000, calm, hit: (x, y, big) => { squash = Math.min(1, squash + big * .5); if (!calm) shake = Math.min(.55, shake + big * .12); knock(big); }, ate: () => { mouth = .18; } });
  async function fit() {
    const { width } = root.getBoundingClientRect(), mine = ++drawing;
    if (!width) return;
    scale = width / WIDE * Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(WIDE * scale); canvas.height = Math.round(HIGH * scale);
    root.style.setProperty("--u", width / WIDE + "px");
    sheets = new Map(); tags = new Map(); backdrop = el("canvas", { width: canvas.width, height: canvas.height });
    const c = backdrop.getContext("2d"); c.scale(scale, scale); scenery(c, me.look, k * 13 + 5);
    crowd.fit(scale);
    const made = await portrait(me, root, scale).catch(() => portrait({ art: me.icon }, root, scale));
    if (mine !== drawing) return;
    shape = made; body = null; crowd.wide = made.box[2]; crowd.tear(made.one, made.box);
  }

  // --- Was fliegt und leuchtet ---
  let words = [], clock = 0, shake = 0, squash = 0, stab = 0, mouth = 0, glad = 0, sad = 0, shown = 0, chatter = -9, last = 0, told = "", memoOff = 0, late = false, keyed = false, ticked = 0, numberAt = 0, heardAt = 0, boomAt = 0, pushed = null, rain = 0, slow = 16, gone = false;
  const say = (kind, sure = false) => { if (!sure && clock - chatter < 5) return; chatter = clock; g.say(g.some(LINES[kind])); };
  /** Viele kleine Treffer klingen wie einer, höchstens zwölf je Sekunde */
  const knock = big => { if (big >= 1 && clock > boomAt) { boomAt = clock + .24; noise.boom(.35); } else if (clock > heardAt) { heardAt = clock + .085; noise.key(); } };
  /** Schrift wird einmal gemalt und dann nur noch geschoben. Was breiter als most wäre, wird kleiner. */
  function tag(text, size, fill, most = 580) {
    const key = text + size + fill + most;
    if (tags.has(key)) return tags.get(key);
    if (tags.size > 90) tags.delete(tags.keys().next().value);
    const one = el("canvas"), c = one.getContext("2d"), font = `${size}px Shrikhand, Barlow, sans-serif`; c.font = font;
    const wide = c.measureText(text).width + size * .5, z = Math.min(1, most / wide), w = wide * z, h = size * 1.5 * z; one.width = Math.ceil(w * scale); one.height = Math.ceil(h * scale); one.w = w; one.h = h;
    c.scale(scale * z, scale * z); c.font = font; c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round"; c.strokeStyle = INK; c.lineWidth = Math.max(5, size * .24); c.strokeText(text, w / 2 / z, h / 2 / z); c.fillStyle = fill; c.fillText(text, w / 2 / z, h / 2 / z);
    tags.set(key, one);
    return one;
  }
  const label = (text, x, y, size, fill, side = .5, most = 580) => { const one = tag(text, size, fill, most); ctx.drawImage(one, x - one.w * side, y - one.h / 2, one.w, one.h); return one.w; };
  const word = (x, y, text, { size = 26, fill = CREAM, long = .8, rise = 60 } = {}) => { if (words.length > 44) words.shift(); words.push({ x, y, text, size, fill, long, rise, age: 0 }); };
  const rand = (a, b) => a + Math.random() * (b - a);
  function heard(events) {
    for (const { kind, ...one } of events) {
      if (kind === "bite") { squash = stab = 1; crowd.stab([one.x, one.y], 1 + firm.count.fork, one.spot); if (clock > numberAt) { numberAt = clock + .26; word(one.x + rand(-95, 95), one.y - rand(30, 70), "+" + short(one.much), one.spot ? { size: 34, fill: GOLD } : { size: 22 }); } if (one.spot) noise.pick(); else knock(.3); }
      if (kind === "floor") { shake = calm ? 0 : 1; crowd.crash(20 + 70 * most * firm.done); noise.boom(.6); noise.star(Math.min(3, one.floor)); word(HOME[0], 250, one.last ? t("Letzte Etage!") : t("Etage leer!"), { size: 46, fill: GOLD, long: 1.1 }); if (one.last) { say("last", true); if (!firm.memo) note(MEMO.last); g.hurry?.(true); } else say("floor"); }
      if (kind === "buy") { noise.cash(); const b = buttons[one.name]; b.classList.remove("clicker-bought"); void b.offsetWidth; b.classList.add("clicker-bought"); staff(); }
      if (kind === "gold") { noise.magic(); glad = 1.2; crowd.glitter(one.x, one.y, 40, 1.4); word(one.x, one.y, t("Turbo ×3!"), { size: 42, fill: GOLD, long: 1.1 }); say("gold"); }
      if (kind === "fake") { noise.refuse(); sad = 1.2; word(one.x, one.y, t("Abo-Falle!"), { size: 38, fill: OUCH, long: 1.2 }); say("fake", true); }
      if (kind === "shred") { crowd.glitter(one.x, one.y, 24); word(one.x, one.y, t("Geschreddert"), { size: 28 }); }
      if (kind === "letter") { noise.refuse(); sad = 1.6; word(one.x, one.y - 20, t("Das war Omas Brief!"), { size: 34, fill: OUCH, long: 1.4 }); word(540, 90, t("−3 Sekunden"), { size: 26, fill: OUCH, long: 1.4, rise: 10 }); say("letter", true); }
      if (kind === "post") { noise.letter(true); glad = 1; word(WIDE / 2, 200, t("Oma hat Geld beigelegt"), { size: 32, fill: HAPPY, long: 1.3 }); say("post"); }
      if (kind === "spawn") { if (one.what === "letter") { noise.letter(false); voice.textContent = t("Omas Brief kommt, loslassen"); } else voice.textContent = one.what === "fake" ? t("Köder mit Sternchen: {0}", text(FAKES, one)) : t("Köder: {0}", text(GOLDEN, one)); }
      if (kind === "memo") { note((firm.is("choir") ? SONG : MEMO)[one.trick].replace("{0}", GEAR[one.name][0]), one.at - firm.time); noise.letter(true); }
      if (kind === "strike") { noise.alarm(); memo.hidden = true; obstacle(one); }
      if (kind === "over") { sad = 1; obstacle(); word(WIDE / 2, 330, t("Zu spät!"), { size: 36, fill: OUCH }); }
      if (kind === "answer") {
        if (!one.right) { noise.refuse(); sad = 1; word(WIDE / 2, 330, t("Daneben!"), { size: 38, fill: OUCH }); } else { noise.pick(); if (!one.open) { word(WIDE / 2, 330, t("Weg damit!"), { size: 40, fill: HAPPY }); canvas.focus({ preventScroll: true }); } }
        obstacle();
      }
      if (kind === "cast") { g.shout("> " + one.spell, MINT); obstacle(); if (one.spell === "EXPUNGE") { shake = calm ? 0 : 1; crowd.crash(60 + 40 * one.strength); noise.boom(1 + one.strength * .3); } else noise.magic(); }
      if (kind === "sleep") word(300, 545, t("Der Praktikant schläft"), { size: 26, long: 1.3, rise: 14 });
      if (kind === "ring") { noise.alarm(); g.shout(t("Besetzt!"), OUCH); }
      if (kind === "caps") g.shout(one.loud ? t("KLICKS ZÄHLEN DOPPELT") : t("helfer zählen doppelt"), one.loud ? GOLD : HAPPY);
      if (kind === "singer") g.shout(t("Einer singt nicht mehr"), GOLD);
      if (kind === "evict") { word(WIDE / 2, 545, t("{0}: aus dem Speicher geflogen", GEAR[one.name][0]), { size: 26, fill: OUCH, long: 1.4, rise: 14 }); staff(); }
      if (kind === "door") noise.alarm();
      if (kind === "paid") noise.cash();
    }
  }
  const text = (list, { n }) => list[n % list.length];
  /** Für jeden Kauf kommen Leute dazu. Die ältere Belegschaft ist von Anfang an da. */
  const staff = () => { for (const name of plan.helpers) crowd.hire(name, firm.count[name]); for (const name of plan.crew) crowd.hire(name, 2 + Math.round(firm.done * 2)); };

  // --- Regal, Rundmail, Schikanen ---
  /** Nach einem Klick mit Maus oder Finger soll die Leertaste wieder klicken und nicht noch einmal kaufen */
  const back = event => { if (event.detail > 0) canvas.focus({ preventScroll: true }); };
  const icon = shapes => { const one = el("canvas", { width: 96, height: 96, "aria-hidden": "true" }), c = one.getContext("2d"); c.scale(.96, .96); c.translate(7, 7); c.scale(.86, .86); paint(c, shapes); return one; };
  /** Gedrückt halten kauft weiter, höchstens dreimal je Sekunde */
  const push = name => { buy(name); pushed = { name, at: clock + .4 }; }, let_go = () => { pushed = null; };
  const buttons = Object.fromEntries(plan.helpers.map((name, i) => { let finger = false; return [name, el("button", { type: "button", className: "clicker-buy", title: `${GEAR[name][1]} ${t("Taste {0}", i + 1)}`, on: {
    pointerdown: event => { if (!event.button) { finger = true; push(name); } }, pointerup: let_go, pointercancel: let_go, pointerleave: let_go, contextmenu: event => event.preventDefault(), click: event => { back(event); if (!finger) buy(name); finger = false; } } },
  icon(GEAR[name][2]), el("span", { textContent: GEAR[name][0] }), el("b"), el("i", { hidden: true }))]; }));
  shop.append(...Object.values(buttons));
  const act = work => { firm.events = []; const good = work(); heard(firm.events.splice(0)); return good; };
  const buy = (name, quiet = false) => { if (!act(() => firm.buy(name))) { if (!quiet) noise.refuse(); return; } prices(); };
  const pay = () => { if (!act(() => firm.pay())) noise.refuse(); };
  function prices() {
    for (const [name, button] of Object.entries(buttons)) {
      const full = firm.titled(name), price = firm.price(name), n = firm.count[name], [, , cost, badge] = button.children, words = full ? t("Dr.") : short(price), poor = full || firm.money < price, nap = name === "intern" && firm.awake <= 0;
      if (cost.textContent !== words) cost.textContent = words;
      if (badge.textContent !== String(n)) { badge.textContent = n; badge.hidden = !n; }
      for (const [key, value] of [["poor", poor && !nap], ["dull", firm.dull?.name === name || firm.block?.name === name], ["nap", nap], ["first", firm.is("wait") && !firm.buys && !poor]]) if (button.classList.contains("clicker-" + key) !== value) button.classList.toggle("clicker-" + key, value);
      const label = t("{0}, kostet {1}, schon {2}", GEAR[name][0], words, n);
      if (button.getAttribute("aria-label") !== label) button.setAttribute("aria-label", label);
    }
    for (const [name, button] of Object.entries(spells)) button.disabled = !firm.spells[name] || Boolean(firm.waiting);
    if (door.hidden === Boolean(firm.door)) door.hidden = !firm.door;
    if (firm.door) { const words = t("Winzige Gebühr: {0}", short(firm.door)); if (door.textContent !== words) door.textContent = words; door.disabled = firm.money < firm.door; }
  }
  function note(words, long = 4) {
    memo.replaceChildren(el("small", { textContent: firm.is("choir") ? t("Der Chor singt") : t("An: alle. Cc: du (versehentlich)") }), el("b", { textContent: words }));
    memo.hidden = false; memoOff = clock + long;
  }
  function obstacle(news) {
    const { block } = firm;
    if (news && !block) g.shout({ price: t("Preiserhöhung!"), flee: t("Der Link rennt weg!") }[news.trick], OUCH);
    wall.hidden = !block; wall.className = `clicker-block clicker-${block?.kind}`;
    if (!block) { wall.replaceChildren(); return; }
    const choice = (i, words, className) => el("button", { type: "button", className, textContent: words, on: { click: event => { back(event); act(() => firm.answer(i)); } } });
    if (block.kind === "cookie") {
      const two = [choice(1, t("Alles annehmen"), "clicker-yes"), choice(0, t("ablehnen"), "clicker-no")];
      wall.replaceChildren(el("p", { textContent: t("Wir und unsere 812 Partner möchten dich gern näher kennenlernen. Kekse?") }), el("div", {}, ...block.flip ? two.reverse() : two));
    }
    if (block.kind === "captcha") {
      const random = dice(block.n), others = [[ART[1], t("Pille")], [ART[3], t("Chip")], [ART[4], t("Fisch")], [ART[5], t("Paket")], [ART[6], t("Pumpe")]];
      wall.replaceChildren(el("p", { textContent: t("Ist „{0}“ ein Mensch? Tipp beide Dosen an.", GEAR[block.name][0]) }), el("div", { className: "clicker-six" }, ...Array.from({ length: 6 }, (_, i) => {
        const [shapes, name] = block.want.has(i) ? [TIN, t("Dose")] : others[Math.floor(random() * others.length)], one = choice(i, "", block.got.has(i) ? "clicker-done" : ""); one.append(icon(shapes)); one.setAttribute("aria-label", name); one.disabled = block.got.has(i); return one; })));
    }
    if (block.kind === "decoy") wall.replaceChildren(el("p", { textContent: t("Nur ein Knopf ist echt. Die anderen sind Werbung.") }), el("div", { className: "clicker-four" }, ...Array.from({ length: 4 }, (_, i) => { const one = choice(i, t("WEITER"), "clicker-yes"); if (i !== block.real) one.append(el("small", { textContent: t("Anzeige") })); one.disabled = block.gone.includes(i); return one; })));
    if (keyed) wall.querySelector("button:not([disabled])")?.focus();
  }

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
  /** Der wandernde Link. Wer ihn trifft, sieht ihn leuchten */
  function link() {
    const [x, y] = firm.link, word = t("abmelden"), hit = (firm.held || firm.coast > 0 || firm.idle > 0) && firm.over(firm.idle > 0 ? firm.link : firm.point, firm.link, 52);
    ctx.font = "600 27px Barlow, sans-serif"; const w = ctx.measureText(word).width + 30;
    if (hit) { ctx.beginPath(); ctx.arc(x, y, 60 + (calm ? 0 : Math.sin(clock * 20) * 4), 0, 7); ctx.strokeStyle = WHITE; ctx.lineWidth = 11; ctx.stroke(); ctx.strokeStyle = GOLD; ctx.lineWidth = 6; ctx.stroke(); }
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - 20, w, 40, 20); ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.stroke(); ctx.fillStyle = hit ? GOLD : WHITE; ctx.fill();
    ctx.fillStyle = "#1f4fc4"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(word, x, y - 1); ctx.fillRect(x - w / 2 + 15, y + 12, w - 30, 2.5);
  }
  /** Was die Hausregel gerade macht, in einer Zeile */
  function status() {
    if (firm.is("wait") && !firm.buys) return [t("Kauf die Gabel. Vorher läuft keine Uhr."), GOLD];
    if (firm.leak > 0) return [t("Abo-Falle: Die Hälfte geht an die Firma"), OUCH];
    if (firm.flat > 0) return [t("Nebenwirkung: Alle liegen flach"), OUCH];
    if (firm.ringing) return [t("Besetzt! Nur Klicks zählen"), OUCH];
    if (firm.is("course")) return [t("Pfandkurs ×{0}", number.format(Math.round(firm.course * 10) / 10)), firm.course > 1.3 ? HAPPY : firm.course < .8 ? OUCH : CREAM];
    if (firm.is("sale")) return [t("Rabatt: {0} %", Math.round(100 - 100 * Math.max(.3, .97 ** (firm.time - firm.bought)))), CREAM];
    if (firm.is("caps")) return firm.loud ? [t("KLICKS ZÄHLEN DOPPELT"), GOLD] : [t("helfer zählen doppelt"), HAPPY];
    if (firm.is("ink")) return [t("Teuerung: +{0} %", Math.round(100 * 1.1 ** firm.buys - 100)), CREAM];
    if (firm.singers) return [t("Es singen noch {0}", firm.singers), OUCH];
    return null;
  }
  function draw(dt) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backdrop, 0, 0);
    const jolt = calm ? 0 : shake * 11, [x, y] = firm.spot, wobble = calm ? 0 : Math.sin(clock * 13) * .028 * crowd.wild + (firm.floor % 2 ? .02 : -.02) * Math.min(1, firm.floor), press = calm ? 0 : squash * .045;
    ctx.setTransform(scale, 0, 0, scale, rand(-.5, .5) * jolt * scale, rand(-.5, .5) * jolt * scale);
    if (firm.turbo > 0) { const glow = ctx.createRadialGradient(x, y, 60, x, y, 230); glow.addColorStop(0, "#ffd21fcc"); glow.addColorStop(1, "#ffd21f00"); ctx.fillStyle = glow; ctx.fillRect(x - 230, y - 230, 460, 460); }
    crowd.back(ctx);
    if (!gone) {
      ctx.fillStyle = "#3b0a1833"; ctx.beginPath(); ctx.ellipse(x, y + 146, 130, 18, 0, 0, 7); ctx.fill();
      if (shape) { ctx.save(); ctx.translate(x, y + 150); ctx.rotate(wobble); ctx.scale(1 + press, 1 - press); ctx.drawImage(house(), -150, -300, 300, 300); ctx.restore(); }
    }
    const mood = sad > 0 ? "sad" : glad > 0 || firm.state === "won" ? "glad" : mouth > 0 ? "open" : "calm", chew = calm || mouth <= 0 ? 0 : Math.sin(clock * 24) * .04;
    ctx.save(); ctx.translate(84, FLOOR + 6); ctx.scale(1 + chew, 1 - chew); ctx.drawImage(g.face(mood), -84, -168, 168, 168); ctx.restore();
    crowd.front(ctx);
    words = words.filter(one => (one.age += dt) < one.long);
    for (const one of words) { const z = one.age / one.long, mark = tag(one.text, one.size, one.fill), grow = calm ? 1 : .6 + .4 * Math.min(1, one.age * 9), w = mark.w * grow, h = mark.h * grow; ctx.globalAlpha = Math.min(1, (1 - z) * 3); ctx.drawImage(mark, Math.max(0, Math.min(WIDE - w, one.x - w / 2)), one.y - one.rise * z - h / 2, w, h); }
    ctx.globalAlpha = 1;
    // Ab hier liegt alles vorn, was man treffen oder lesen soll
    if (firm.linked && firm.state === "play") link();
    for (const one of firm.things) {
      if (one.kind !== "letter") { banner(one); continue; }
      ctx.save(); ctx.translate(one.x, one.y + (calm ? 0 : Math.sin(one.age * 4) * 7)); if (!calm) ctx.rotate(Math.sin(one.age * 5) * .12); ctx.beginPath(); ctx.arc(0, 0, 56, 0, 7); ctx.fillStyle = "#ffffffaa"; ctx.fill(); ctx.drawImage(picture("letter", 96, LETTER), -48, -48, 96, 96); ctx.restore();
    }
    const [px, py] = firm.point;
    if (stab > 0 || firm.held) { ctx.save(); ctx.translate(px + 30, py + 36 - (calm ? 0 : stab * 14)); ctx.rotate(-.5); ctx.drawImage(picture("fork", 74, GEAR.fork[2]), -37, 0, 74, 74); ctx.restore(); }
    if (keyed && !firm.at && !firm.held) { ctx.beginPath(); ctx.arc(px, py, 20, 0, 7); ctx.strokeStyle = CREAM; ctx.lineWidth = 4; ctx.stroke(); }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const wide = label(digits(firm.money), 4, 32, 46, GOLD, 0, 300), hot = firm.left < 10;
    label(unit(firm.money), wide, 24, 24, CREAM, 0, 520 - wide); label(t("+{0} je Sekunde", short(firm.work + (firm.held ? firm.hand * PACE : 0))), wide, 50, 19, CREAM, 0, 520 - wide);
    const many = firm.floors.length, part = firm.state === "won" ? 0 : Math.max(0, firm.hp / firm.floors[Math.min(firm.floor, many - 1)]), one = 330 / many;
    firm.floors.forEach((_, i) => { ctx.beginPath(); ctx.roundRect(10 + i * one, 70, one - 4, 15, 4); ctx.fillStyle = i < firm.floor ? HAPPY : INK; ctx.fill(); if (i === firm.floor) { ctx.beginPath(); ctx.roundRect(12 + i * one, 72, (one - 8) * (1 - part), 11, 3); ctx.fillStyle = GOLD; ctx.fill(); } });
    if (firm.heap > .08) label(t("Haufen +{0} %", Math.round(firm.heap * 50)), 352, 77, 19, firm.heap > .7 ? GOLD : CREAM, 0, 240);
    ctx.beginPath(); ctx.arc(562, 38, 31, 0, 7); ctx.fillStyle = INK; ctx.fill(); ctx.beginPath(); ctx.moveTo(562, 38); ctx.arc(562, 38, 27, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, firm.left / plan.time)); ctx.closePath(); ctx.fillStyle = hot ? RED : GREEN; ctx.fill();
    label(String(Math.ceil(firm.left)), 562, 39, 28, WHITE);
    const now = !gone && status(); if (now) label(now[0], WIDE / 2, 500, 25, now[1]);
  }
  function show() {
    const rest = firm.floors.length - firm.floor, now = { count: Math.ceil(firm.left), score: firm.score, aims: [[me.name, me.icon, rest]], bar: firm.bar }, key = [now.count, now.score, rest].join();
    if (key !== told) { told = key; g.show(now); }
  }

  // --- Bedienung ---
  const hands = new Set(), place = event => { const box = canvas.getBoundingClientRect(); return [(event.clientX - box.left) / box.width * WIDE, (event.clientY - box.top) / box.height * HIGH]; };
  on(canvas, "pointerdown", event => {
    if (event.button) return;
    event.preventDefault(); canvas.focus({ preventScroll: true }); canvas.setPointerCapture?.(event.pointerId); noise.open(); keyed = false;
    const old = firm.at; firm.at = place(event); act(() => firm.press());
    if (hands.size && firm.things.some(one => one.gone)) firm.at = old; else hands.add(event.pointerId);   // der zweite Finger schnappt nur kurz zu
    firm.hold(hands.size > 0);
  });
  on(canvas, "pointermove", event => { if (hands.has(event.pointerId)) firm.at = place(event); });
  for (const kind of ["pointerup", "pointercancel"]) on(canvas, kind, event => { hands.delete(event.pointerId); firm.hold(hands.size > 0); });
  on(canvas, "contextmenu", event => event.preventDefault());
  const drop = () => { hands.clear(); let_go(); firm.held = false; firm.coast = 0; };
  on(globalThis, "blur", drop);
  on(globalThis, "keydown", event => {
    const { key, target } = event, button = target?.closest?.("button"), n = "1234".indexOf(key);
    if (event.ctrlKey || event.metaKey || event.altKey || firm.waiting || g.paused() || /^(input|textarea|select)$/i.test(target?.tagName || "") || button && !root.contains(button)) return;
    if (key === " " || key === "Enter") {
      keyed = true;
      if (!button || event.repeat) event.preventDefault();   // wer noch hält, wenn ein Banner aufgeht, soll ihn nicht aus Versehen annehmen
      if (button || event.repeat) return;
      noise.open(); firm.at = null; act(() => firm.press()); firm.hold(true); return;
    }
    if (!event.repeat) {
      if (key.length === 1 && n >= 0 && plan.helpers[n]) push(plan.helpers[n]);
      else if (key === "5" && firm.door) pay();
      else if (/^[sS]$/.test(key)) act(() => firm.snatch());
      else if (/^[eE]$/.test(key) && spells.EXPUNGE) cast("EXPUNGE");
      else if (/^[iI]$/.test(key) && spells.IDLE) cast("IDLE");
      else return;
    }
    event.preventDefault();
  });
  on(globalThis, "keyup", event => { if (event.key === " " || event.key === "Enter") firm.hold(hands.size > 0); if (/^[1-4]$/.test(event.key)) let_go(); });
  async function cast(name) {
    if (!firm.cast(name)) return;
    drop(); prices();
    const strength = await g.spell(name).catch(() => 0);
    if (firm.waiting === name) act(() => firm.release(strength ?? 0));
    canvas.focus({ preventScroll: true });
  }

  // --- Ablauf ---
  const watch = globalThis.ResizeObserver && new globalThis.ResizeObserver(fit);
  g.fed?.(n => firm.feed(n));
  if (watch) watch.observe(root); else fit(); staff(); prices(); show(); say("start", true); canvas.focus({ preventScroll: true });
  let frame = 0;
  const won = await new Promise(resolve => {
    let busy = false, end = 0;
    if (g.signal) on(g.signal, "abort", () => resolve(false));
    if (g.signal?.aborted) { resolve(false); return; }
    const tick = now => {
      const past = now - last, dt = Math.min(.05, past / 1000 || 0); last = now;
      frame = requestAnimationFrame(tick);
      if (g.paused()) return;
      // Wird es zäh, wird es weniger. Läuft es wieder, darf es wieder mehr werden.
      if (past < 200) slow += (past - slow) * .05;
      crowd.quality = Math.max(.2, Math.min(1, crowd.quality + (slow > 20 ? -.35 : .08) * dt));
      clock += dt;
      heard(firm.step(dt));
      const last_ = firm.floor === firm.floors.length - 1, wild = most * Math.min(1, last_ ? .8 + .2 * firm.done : (.1 + .8 * firm.done ** 1.2) * Math.min(1, .3 + firm.time / 14));
      crowd.step(dt, { spot: firm.spot, wild, heap: gone ? 0 : (.3 + .7 * firm.heap) * (.3 + .7 * firm.done), still: firm.flat > 0 || firm.ringing, asleep: firm.awake <= 0, last: last_ && firm.state === "play" && !firm.waiting });
      if (pushed && clock > pushed.at) { pushed.at = clock + .34; buy(pushed.name, true); }
      if (wild > .35 && firm.state === "play" && (rain += dt * wild * (calm ? 2 : 16)) > 1) { rain = 0; word(rand(40, 560), rand(200, 470), "+" + short(firm.work * rand(.04, .3)), { size: g.some([18, 22, 26, 32]), fill: g.some([CREAM, GOLD, HAPPY]), rise: -80, long: .9 }); }   // Zahlenregen
      shake = Math.max(0, shake - dt * 3); squash = Math.max(0, squash - dt * 9); stab = Math.max(0, stab - dt * 8); mouth = Math.max(0, mouth - dt); glad = Math.max(0, glad - dt); sad = Math.max(0, sad - dt);
      if (!memo.hidden && clock > memoOff) memo.hidden = true;
      if (!late && firm.left < 10 && firm.state === "play") { late = true; say("late", true); g.hurry?.(true); }
      if (firm.left < 5 && firm.state === "play" && Math.ceil(firm.left) !== ticked) { ticked = Math.ceil(firm.left); noise.tick(); }
      if (backdrop) draw(dt);
      if (clock - shown > .1) { shown = clock; prices(); show(); }
      if (end) { if (clock > end) resolve(true); return; }
      if (firm.state === "won") { end = clock + (calm ? .9 : 1.9); shake = calm ? 0 : 1; gone = true; crowd.blast(); noise.boom(1.5); noise.cheer(2); wall.hidden = memo.hidden = true; say("won", true); }
      if (busy) return;
      if (firm.waiting === "finale") { busy = true; drop(); g.finale().catch(() => 0).then(strength => { busy = false; act(() => firm.finish(strength ?? 0)); if (firm.state === "play") g.shout(t("Da zuckt noch etwas!"), OUCH); }); }
      if (firm.state === "lost") { busy = true; drop(); Promise.resolve(g.more(t("Sekunden"))).catch(() => 0).then(more => { if (!more) { resolve(false); return; } busy = late = false; g.hurry?.(false); firm.rescue(more); canvas.focus({ preventScroll: true }); }); }
    };
    frame = requestAnimationFrame(tick);
  });
  cancelAnimationFrame(frame); show(); g.hurry?.(false);
  if (firm.state === "play") firm.state = "lost";   // abgebrochen: Es wird nichts mehr angenommen
  watch?.disconnect(); for (const off of undo) off(); drawing++; root.remove(); sheets.clear(); tags.clear();
  return { won, score: firm.score, stars: won ? firm.stars : 0, spare: won ? firm.spare : 0, ...won ? {} : { why: WHY[firm.why] } };
}
