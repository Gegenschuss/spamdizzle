// Klickbetrug, die Regeln: ein Betrieb, der bleibt, und zwölf Firmen, die nacheinander aufgefressen werden. Ohne Bild und Ton, dieselbe Saat bringt dasselbe Spiel.

import { dice } from "./match.js";

/** Der gespeicherte Betrieb: [kleinster Wert, größter Wert, ganze Zahl?], bei einer Liste dazu ihre Länge und dieselbe Angabe für jeden Eintrag.
 * Fehlt etwas oder ist es keine endliche Zahl, gilt der kleinste Wert, sonst wird auf die Grenzen gestutzt und abgerundet. Unbekanntes fliegt raus. Mehr wird nicht geprüft. */
export const SHAPE = {
  v: [1, 1, true], at: [0, 1e14, true], runs: [0, 1e6, true], sum: [0, 1e30], money: [0, 1e30],   // Fassung, wann gespeichert (Millisekunden), Insolvenzen, je verdient, Pfand
  firm: [1, 13, true], part: [0, 1], time: [0, 1e9], first: [0, 1e9], scene: [0, 12, true], auto: [0, 1, true], mails: [0, 1e9, true],   // welche Firma, wie viel davon schon weg ist, gespielte Sekunden in dieser Runde, und wie viele es beim ersten Durchspielen waren, gezeigte Szenen, Prokurist an, echter Spam
  soup: [0, 9, true], vow: [0, 4, true], vows: [0, 15, true],   // so viele Buchstaben schwimmen in Omas Suppe, die Auflage, die gerade gilt, und welche schon erfüllt sind, je ein Bit, siehe VOWS
  ready: [0, 220, false, 3], pact: [0, 8, true, 3],   // so lange ruhen die Zauber noch, und welche Vereinbarungen gelten, siehe PACTS (0: noch keine)
  staff: [0, 1000, true, 13], tier: [0, 4, true, 13], extra: [0, 1, true, 17],   // Helfer je Sorte, ihre Ausbaustufe, sonstige Ausbauten
};
const number = (x, [low, high, whole]) => { const n = typeof x === "number" && Number.isFinite(x) ? Math.min(high, Math.max(low, x)) : low; return whole ? Math.floor(n) : n; };
/** Räumt einen gespeicherten Betrieb auf -> Betrieb oder null, wenn es keiner ist */
export function sane(firm) {
  if (!firm || typeof firm !== "object" || Array.isArray(firm) || firm.v !== 1) return null;
  return Object.fromEntries(Object.entries(SHAPE).map(([key, rule]) => [key, rule[3] ? Array.from({ length: rule[3] }, (_, i) => number(Array.isArray(firm[key]) ? firm[key][i] : 0, rule)) : number(firm[key], rule)]));
}

export const WIDE = 600, HIGH = 800, HOME = [300, 262], BIG = 138;   // wo die Firma steht und wie groß sie ist
export const LINK = 52, PACE = 4, COAST = .3;   // so nah am wandernden Abmelde-Link zählt ein eigener Klick dreifach. So oft je Sekunde klickt, wer hält, und so lange nach dem Loslassen noch
const HASTE = .12, SHARE = .035, BITE = .09;   // schneller hintereinander geht nicht, und so viel vom Ertrag der Helfer bringt jeder eigene Klick mit und jeder Biss des Maskottchens
/** Die Belegschaft, vom Billigsten zum Teuersten. Die letzte Sorte kommt erst nach der dritten Insolvenz. */
export const STAFF = ["oma", "intern", "shred", "bots", "call", "cloud", "tube", "chain", "law", "data", "past", "hole", "card"];
const COST = i => 12 * 9 ** i, RATE = i => 6.5 ** i, MORE = 1.15;   // was der erste kostet, was jeder je Sekunde schafft, und um so viel teurer wird jeder weitere
export const TIERS = [10, 25, 50, 100], TRIPLE = 3;   // ab so vielen Stück gibt es den nächsten Ausbau. Er verdoppelt die Sorte und kostet das Dreifache des Stückpreises
/** Drei Leihgaben, eine aus jedem Kapitel: alle so viele Sekunden eine Ladung. Jede schafft im Schnitt so viel wie die erste Oma und außerdem ein wenig vom Ertrag aller. */
export const GIFTS = { cannon: 9, viking: 14, three: 21 };
/** Sonstige Ausbauten: [Art, der wievielte, ab welcher Firma]. fork stärkt eigene Klicks, self das Maskottchen, gold die Schlagzeilen, all den ganzen Betrieb */
export const EXTRA = [["fork", 1, 1], ["fork", 2, 4], ["fork", 3, 7], ["fork", 4, 10], ["self", 1, 2], ["self", 2, 5], ["self", 3, 9], ["gold", 1, 3], ["gold", 2, 8], ["all", 1, 2], ["all", 2, 3], ["all", 3, 5], ["all", 4, 6], ["all", 5, 8], ["all", 6, 9], ["all", 7, 11], ["all", 8, 12]];
const DEAR = { fork: 5, self: 8, gold: 10, all: 14 }, ALL = 1.2, STALE = .15;   // so viele Stück der neuesten Sorte kostet das, so viel bringt jeder „all“, und auf so viel fällt der Preis eines Ladenhüters
/** Die zwölf Firmen: Name, was sie aushalten, Hausregel. Der Name einer Sorte heißt, dass die hier dreimal so viel schafft. 4, 8 und 12 sind Endgegner. Danach kommt nur noch das Gericht. */
export const FIRMS = [["box", 6e4, ""], ["boss", 3.4e6, "oma"], ["customs", 3e7, "toll"], ["return", 4e8, "shred"], ["support", 5.9e9, "call"], ["bank", 2.8e10, "course"], ["pyramid", 4.3e11, "pyramid"], ["calendar", 3.2e12, "week"], ["giant", 2.1e13, "memory"], ["copier", 5.9e13, "copies"], ["palace", 3.2e14, "sale"], ["rear", 4.5e15, "hole"], ["court", 1e18, ""]];
export const FLOORS = 5, BOSS = 4, LAST = 12;
const SALE = [.5, .12];   // Räumungsverkauf in der letzten Firma: So viel schneller kommen die Schlagzeilen, erst überall, dann auf der letzten Etage
/** In wie vielen Sekunden es zwei und drei Sterne gibt, und bei wie vielen Kalorien sie deshalb am Balken stehen */
export const QUICK = [5400, 3300], worth = seconds => 12000 - seconds * .6;
export const STARS = QUICK.map(worth);
/** Ab welcher Firma es was gibt */
export const SINCE = { gold: 1, letter: 2, IDLE: 2, cookie: 3, many: 3, EXPUNGE: 5, fake: 5, captcha: 6, SEARCH: 7, price: 8, decoy: 9, soup: 10 };
/** Was die ersten Insolvenzen freischalten */
export const PERKS = { clerk: 1, twice: 2, card: 3 }, HARD = 6, SOONER = 8;   // Prokurist, zwei Hausregeln je Firma, eine neue Sorte, und von dieser Firma an steht jede eine Firma früher im Regal. Ab der sechsten halten die Firmen jedes Mal mehr aus
export const SPELLS = ["IDLE", "EXPUNGE", "SEARCH"], REST = [200, 200, 220];   // so viele Sekunden, bis sie wieder gehen
/** Betriebsversammlung: Nach der dritten, sechsten und neunten Firma stehen zwei Vereinbarungen zur Wahl. Sie gelten bis zur Insolvenz.
 * grans: Jede Oma feuert alle an. fresh: Die neueste Sorte schafft viel mehr. bulk: Alles kostet weniger. hand: Eigene Klicks und Bisse zählen mehr. front: mehr goldene Schlagzeilen.
 * home: Weggehen bringt den vollen Ertrag, und Zauber ruhen kürzer. messy: Der Trümmerhaufen bringt mehr und hält länger. party: Ereignisse und Schikanen bringen mehr. */
export const PACTS = ["grans", "fresh", "bulk", "hand", "front", "home", "messy", "party"], MEET = 3;
const GRANS = [.003, 100], FRESH = 1.4, BULK = .65, HAND = 1.7, FRONT = .4, HOMELY = .4, MESSY = .45, PARTIES = 2.5;   // so gewählt, dass jede beim mittleren Testspieler ungefähr gleich viel Zeit spart
/** Auflagen des Insolvenzverwalters: Ab der zweiten Insolvenz darf man auf etwas verzichten, bis alle zwölf Firmen weg sind. Danach gibt es davon für immer mehr.
 * power: keine Maschinen. hands: Nur Einkaufen zählt, keine eigenen Klicks, keine Zauber, keine goldenen Schlagzeilen. scarce: Jeder weitere Helfer einer Sorte wird schneller teurer. bare: keine sonstigen Ausbauten. */
export const VOWS = ["hands", "power", "scarce", "bare"], CREW = 10;   // CREW: so viele bringt jede Sorte mit, wenn „scarce“ erfüllt ist
const PAID = { power: 3, hands: 3, bare: .5 }, RESTED = .6, SCARCE = 1.25;
export const PLUG = ["shred", "bots", "cloud", "data"];   // was einen Stecker hat
/** Buchstabensuppe: Praktikanten tragen den Titel des Spiels Buchstabe für Buchstabe zu Oma. So viele gehen hinein, um so viel wird mit jedem alles schneller, und so viele Sekunden Ertrag ist ein erwischter Dieb wert */
export const SOUP = 9;
const SPOON = .02, FOUND = 25;
const TRICKS = { cookie: 14, captcha: 16, decoy: 14, price: 18 }, WARN = 4, AGAIN = 60, PRIZE = 3;   // Schikanen und wie lange sie dauern. Jede geht von allein vorbei, keine hält die Klicks auf. Wer sie wegräumt, bekommt so viele Sekunden Ertrag
/** Großereignisse zum Mitmachen, zweimal je Firma: was zu tun ist, wie oft. pop: taucht auf und verschwindet. fall: fliegt im Bogen heraus. swarm: rennt vorbei. rush: die Firma selbst, so schnell es geht */
export const SHOWS = { support: ["pop", 10], bank: ["fall", 12], pyramid: ["swarm", 10], calendar: ["rush", 55], giant: ["pop", 12], copier: ["fall", 14], palace: ["swarm", 12], rear: ["fall", 14] };
const SHOWTIME = 16, SHOWN = [1, 3], EVERY = { pop: .85, fall: .75, swarm: .8 }, CATCH = .8, ALLOF = 20, DROP = 640, HALF = 46;   // so lange, auf welchen Etagen, wie dicht, so viele Sekunden Ertrag je Treffer und wenn alle erwischt sind. Wer nur zusieht, verliert nichts
const AWAY = 8 * 3600, DOZE = .5, NEARLY = .996, MAIL = 30, MAILS = 20;   // so lange wird allein weitergearbeitet, so schnell, und bis kurz vor Schluss. Eine echte Spammail bringt so viele Sekunden Ertrag, höchstens so viele zählen auf einmal
const LASTFLOOR = 2, FRENZY = 8, STREAK = 5, WITHIN = 4, BREATH = 20;   // auf der letzten Etage zählt alles doppelt. So viele Treffer auf dem Link in so vielen Sekunden bringen den Klickrausch, so lange, und so lange ist danach Pause
const HEAP = .15, WEEK = 20, ROOM = 4;   // so viel mehr bringt alles bei vollem Trümmerhaufen, so lange ist im Kalender eine Sorte dran, so viele Sorten passen in den Großrechner

export class Works {
  /** saved: der gespeicherte Betrieb oder null. stars: Sterne aus den drei Kapiteln, jeder bringt 0,3 Prozent mehr */
  constructor({ saved = null, stars = 0, seed = 1, calm = false } = {}) {
    const { part, ...old } = sane(saved) || sane({ v: 1 });
    Object.assign(this, old, { random: dice(seed), stars: Math.max(0, Math.min(324, Number(stars) || 0)), calm, events: [] });
    this.eaten = this.whole * part;
    Object.assign(this, { at: null, aim: [HOME[0], HOME[1] + 60], steered: -9, held: false, coast: 0, wait: 0, lick: 1, last: -1, clock: 0, spot: [...HOME], link: [...HOME], angle: this.random() * 6, things: [], ids: 0, nextGold: 14, nextFake: 70, nextLetter: 40, nextThief: 9, nextMemo: 40, nextBuy: 1, heap: 0, turbo: 0, idle: 0, leak: 0, frenzy: 0, rested: 0, hits: [], block: null, memo: null, dull: null, show: null, due: false, trick: "", waiting: null, copies: 0, bought: -99, shown: {}, gift: Object.fromEntries(Object.entries(GIFTS).map(([name, every]) => [name, every * .4])) });
  }
  tell(kind, more = {}) { this.events.push({ ...more, kind }); }
  /** Zum Wegspeichern */
  save(now) { return sane({ ...Object.fromEntries(Object.keys(SHAPE).map(key => [key, this[key]])), v: 1, at: now, part: this.done }); }

  // --- Rechnen ---
  get name() { return FIRMS[this.firm - 1][0]; }
  /** Hausregeln: eine je Firma, nach der zweiten Insolvenz noch die einer anderen dazu */
  get rules() { const { firm } = this, all = firm > LAST ? [] : [FIRMS[firm - 1][2]], more = FIRMS[(firm + 4) % LAST][2]; if (all.length && this.runs >= PERKS.twice && STAFF.indexOf(more) < this.known) all.push(more); return all.filter(Boolean); }
  is(rule) { return this.rules.includes(rule); }
  /** Welche Versammlung noch aussteht (0 bis 2) oder -1 */
  get meeting() { return this.won ? -1 : this.pact.findIndex((one, i) => !one && this.firm > MEET * (i + 1)); }
  /** Was dort zur Wahl steht. Nach dem Neuladen steht dasselbe da, nach einer Insolvenz etwas anderes. */
  get agenda() {
    const { meeting, pact } = this;
    if (meeting < 0) return [];
    const left = PACTS.filter((_, i) => !pact.includes(i + 1)), random = dice(1 + meeting + this.runs * 3 + this.stars * 1000), [first] = left.splice(Math.floor(random() * left.length), 1);
    return [first, left[Math.floor(random() * left.length)]];
  }
  /** Gilt diese Auflage gerade? Sind alle Firmen weg, ist sie erfüllt. */
  sworn(name) { return this.vow > 0 && !this.won && VOWS[this.vow - 1] === name; }
  /** So viel mal so viel bringt eine erfüllte Auflage für immer, ohne sie 1 */
  paid(name) { return this.did(name) ? PAID[name] : 1; }
  /** Ist diese Auflage schon erfüllt? */
  did(name) { return Boolean(this.vows >> VOWS.indexOf(name) & 1); }
  /** Zwei Auflagen zur Wahl für das nächste Leben, die leichten zuerst */
  get terms() { return this.won && this.runs ? VOWS.filter(name => !this.did(name)).slice(0, 2) : []; }
  /** So viele passen von dieser Sorte noch ins Haus */
  room(i) { return this.sworn("power") && PLUG.includes(STAFF[i]) ? 0 : 1000 - this.staff[i]; }
  agreed(name) { return this.pact.includes(PACTS.indexOf(name) + 1); }
  vote(i) {
    const { meeting, agenda } = this, what = agenda[i];
    if (!what) return false;
    this.pact[meeting] = PACTS.indexOf(what) + 1;
    this.tell("pact", { what });
    return true;
  }
  get whole() { return Math.min(1e28, FIRMS[this.firm - 1][1] * Math.max(1, (this.runs + 1) / HARD) ** 2); }
  /** Ab der dritten Firma kippt die letzte Etage schneller */
  get last_() { return this.firm > 2 && !this.won && this.floor === FLOORS - 1; }
  get boss() { return this.firm % BOSS === 0 && this.firm <= LAST; }
  get done() { return Math.max(0, Math.min(1, this.eaten / this.whole)); }
  get floor() { return Math.min(FLOORS - 1, Math.floor(this.done * FLOORS)); }
  /** Alle zwölf sind pleite, jetzt läuft der Betrieb zum Spaß */
  get won() { return this.firm > LAST; }
  get sale() { return this.firm === LAST; }
  /** Geht dieser Zauber hier überhaupt? */
  able(spell) { return this.has(spell) && !this.sworn("hands"); }
  has(what) { return this.firm >= SINCE[what] || this.runs > 0; }
  get many() { return this.staff.reduce((sum, n) => sum + n, 0); }
  /** Wie viele sonstige Ausbauten dieser Art stehen */
  grown(kind) { return EXTRA.reduce((sum, one, id) => sum + (one[0] === kind ? this.extra[id] : 0), 0); }
  /** Was dauerhaft gilt */
  get bonus() { return (1 + SPOON * this.soup) * (1 + .003 * this.stars) * (1 + this.runs) * ALL ** this.grown("all") * (this.agreed("grans") ? 1 + GRANS[0] * Math.min(GRANS[1], this.staff[0]) : 1); }
  /** Was nur gerade gilt */
  get boost() { return (this.turbo > 0 ? 3 : 1) * (this.idle > 0 ? 2 : 1) * (this.frenzy > 0 ? 2 : 1) * (this.last_ ? LASTFLOOR : 1) * (this.leak > 0 ? .5 : 1) * (1 + (this.agreed("messy") ? MESSY : HEAP) * this.heap); }
  /** So viele Sorten gibt es: jede Firma bringt eine neue, die zweite kommt schon nach der ersten Etage */
  get known() { return Math.min(this.runs >= PERKS.card ? 13 : 12, this.firm === 1 && this.done < .2 ? 1 : this.firm + 1 + (this.runs >= PERKS.card && this.firm >= SOONER ? 1 : 0)); }
  /** Bei der Bank schwanken die Preise, im Palast fallen sie, solange niemand kauft, und der Zoll nimmt von der häufigsten Sorte doppelt */
  get course() { return (this.is("course") ? 1.5 ** Math.sin(this.clock * .3) : 1) * (this.is("sale") ? 1.3 * Math.max(.45, .97 ** (this.clock - this.bought)) : 1) * (this.agreed("bulk") ? BULK : 1); }
  get top() { return this.staff.reduce((top, n, i) => n > this.staff[top] ? i : top, 0); }
  /** Um so viel teurer wird jeder weitere */
  get more() { return this.sworn("scarce") ? SCARCE : MORE; }
  /** Was so viele Stück auf einmal kosten */
  price(i, many = 1) { const { more } = this; return Math.ceil(COST(i) * more ** this.staff[i] * (more ** many - 1) / (more - 1) * this.course * (this.is("toll") && this.top === i ? 2 : 1)); }
  /** So viele gehen sich gerade aus */
  most(i) { return Math.max(0, Math.min(this.room(i), Math.floor(Math.log(1 + this.money / this.price(i) * (this.more - 1)) / Math.log(this.more) + 1e-9))); }
  /** Was eine Sorte je Sekunde schafft, ohne Hausregeln, die mehrere Sorten betreffen */
  strength(i) {
    if (!this.staff[i]) return 0;
    let rate = this.staff[i] * RATE(i) * 2 ** this.tier[i] * this.bonus;
    if (this.is(STAFF[i])) rate *= 3;
    if (PLUG.includes(STAFF[i])) rate *= this.paid("power");
    if (this.is("pyramid") && i) rate *= 1 + Math.min(1, this.staff[i - 1] / 50);
    if (this.is("week") && this.today === i) rate *= 4;
    if (this.known - 1 === i && this.agreed("fresh")) rate *= FRESH;
    return rate;
  }
  /** Im Kalender ist reihum eine der vier neuesten Sorten dran */
  get today() { return this.known - 1 - Math.floor(this.clock / WEEK) % 4; }
  /** Was jede Sorte je Sekunde wirklich schafft */
  get rates() {
    const all = this.staff.map((_, i) => this.strength(i));
    if (this.is("memory")) { const least = [...all].sort((a, b) => b - a)[ROOM - 1]; all.forEach((rate, i) => { all[i] = rate >= least ? rate * 1.6 : 0; }); }
    return all.map((rate, i) => rate * (this.block?.who === i || this.dull?.who === i ? .5 : 1));
  }
  get work() { return this.rates.reduce((sum, rate) => sum + rate, 0); }
  /** Ein Biss des Maskottchens */
  get lap() { return (this.bonus + BITE * this.work) * (this.agreed("hand") ? HAND : 1); }
  /** Ein eigener Klick */
  get hand() { return this.sworn("hands") ? 0 : this.paid("hands") * (this.bonus + SHARE * this.work) * (1 + .1 * this.grown("fork")) * (this.agreed("hand") ? HAND : 1); }
  get self() { return 1 + this.grown("self"); }
  /** Eine Ladung der Leihgaben, auf eine Sekunde gerechnet */
  get lent() { return this.bonus + .02 * this.work; }
  /** Alles, was ohne Zutun hereinkommt */
  get flow() { return this.work + this.self * this.lap + 3 * this.lent; }
  /** So viel mal so viel bringen Ereignisse und weggeräumte Schikanen */
  get treat() { return this.agreed("party") ? PARTIES : 1; }
  /** So lange zählt nach einer goldenen Schlagzeile alles dreifach */
  get gild() { return 3 + .5 * this.grown("gold"); }
  /** Ausbauten, die es gerade zu kaufen gibt, die billigsten zuerst. Was lange liegen bleibt, wird billiger: Wer nie spart, soll sie trotzdem bekommen. */
  get offers() {
    const all = [];
    for (let i = 0; i < this.known; i++) if (this.tier[i] < TIERS.length && this.staff[i] >= TIERS[this.tier[i]]) all.push({ id: STAFF[i] + this.tier[i], kind: "staff", of: i, level: this.tier[i] + 1, price: this.price(i) * TRIPLE });
    EXTRA.forEach(([kind, level, since], i) => { if (!this.extra[i] && this.firm >= since && this.grown(kind) === level - 1 && !this.sworn("bare") && !(kind === "fork" && this.sworn("hands"))) all.push({ id: kind + level, kind, of: i, level, price: Math.ceil(COST(since) * DEAR[kind] * (since === 1 ? .2 : 1) * (this.agreed("bulk") ? BULK : 1)) }); });
    for (const one of all) one.price = Math.ceil(one.price * this.paid("bare") * Math.max(STALE, .984 ** Math.max(0, this.clock - (this.shown[one.id] ??= this.clock) - 20)));
    return all.sort((a, b) => a.price - b.price);
  }
  /** Was sich am schnellsten lohnt -> [Wartezeit bis es sich bezahlt gemacht hat, Preis, kaufen], das Beste zuerst. Daran hält sich der Prokurist. */
  get advice() {
    const { flow, known, offers } = this, all = [], add = (more, price, act) => all.push([price / Math.max(1e-9, more) + Math.max(0, price - this.money) / flow, price, act]);
    for (let i = 0; i < known; i++) if (this.room(i) > 0) { const price = this.price(i); this.staff[i]++; const more = this.flow - flow; this.staff[i]--; add(more, price, () => this.buy(i)); }
    for (const one of offers) add(one.kind === "staff" ? this.rates[one.of] * 1.1 : flow * { fork: .02, self: .08, gold: .03, all: ALL - 1 }[one.kind], one.price, () => this.build(one.id));
    return all.sort((a, b) => a[0] - b[0]);
  }

  // --- Zeit ---
  step(seconds) {
    for (let rest = Math.min(seconds, 1); rest > 1e-9 && !this.waiting; rest -= .05) this.tick(Math.min(rest, .05));
    const { events } = this;
    this.events = [];
    return events;
  }
  tick(dt) {
    this.clock += dt;
    if (!this.won) this.time = Math.min(1e9, this.time + dt);
    for (const name of ["turbo", "idle", "leak", "coast", "frenzy", "rested"]) this[name] = Math.max(0, this[name] - dt);
    if (!this.ready) this.ready = [0, 0, 0];
    this.ready = this.ready.map((left, i) => { if (left > 0 && left <= dt && this.able(SPELLS[i])) this.tell("ready", { spell: SPELLS[i] }); return Math.max(0, left - dt); });
    this.move(dt);
    this.fly(dt);
    this.learn();
    if (this.did("scarce")) for (let i = 0; i < this.known; i++) if (!this.staff[i]) { const to = Math.min(CREW, this.room(i)); if (to) { this.staff[i] = to; this.tell("buy", { who: i, from: 0, to }); } }
    this.heap = Math.max(0, this.heap - (this.agreed("messy") ? .01 : .02) * dt);
    const { boost } = this;
    this.earn(this.work * boost * dt);
    for (const [name, every] of Object.entries(GIFTS)) if ((this.gift[name] -= dt) <= 0) { this.gift[name] += every; const loot = this.lent * boost * every; this.tell("gift", { name, much: loot }); this.earn(loot); }
    if ((this.lick -= dt) <= 0) { this.lick += 1 / this.self; const much = this.lap * boost; this.tell("lick", { much }); this.earn(much); }
    this.wait = Math.max(this.wait - dt, -dt);
    if (this.wait <= 0 && (this.held || this.coast > 0)) { this.wait += 1 / PACE; this.press(true); }
    if (this.auto && this.runs >= PERKS.clerk && this.clock > this.nextBuy) this.clerk();
  }
  /** Der Prokurist kauft das Vernünftigste. Lohnt sich etwas anderes viel mehr, spart auch der Prokurist. */
  clerk() {
    this.nextBuy = this.clock + .35;
    const { advice } = this;
    advice.find(([worth, price]) => price <= this.money && worth < advice[0][0] * 1.5)?.[2]();
  }
  cash(much) { this.money = Math.min(1e30, this.money + much); }
  /** Was abgebissen ist, ist zugleich Pfand */
  earn(much) {
    if (this.waiting || !(much > 0)) return;
    this.cash(much);
    this.sum = Math.min(1e30, this.sum + much);
    const { floor } = this;
    this.eaten += much;
    if (this.eaten < this.whole) { if (this.floor > floor && (this.sale ? this.floor < FLOORS - 1 : SHOWN.includes(this.floor))) this.due = true;   // ganz unten käme das Finale dazwischen
      if (this.floor > floor) this.tell("floor", { floor: this.floor, last: this.floor === FLOORS - 1 }); return; }
    if (this.boss) { this.eaten = this.whole; this.waiting = "finale"; this.tell("finale"); } else this.fall(1);
  }
  /** Eine Firma ist pleite, die nächste rutscht nach. strength 0 bis 2 bestimmt nur, wie laut es wird. */
  fall(strength) {
    const loot = this.flow * 20, { firm } = this;
    this.waiting = this.block = this.memo = this.dull = this.show = null;
    this.due = false;
    this.leak = this.heap = 0;
    this.things = [];
    this.firm = Math.min(LAST + 1, firm + 1);
    this.eaten = 0;
    this.nextMemo = this.clock + 45;
    this.tell("fall", { firm, loot, strength });
    this.cash(loot);
    this.sum = Math.min(1e30, this.sum + loot);
    if (firm === LAST) { if (!this.runs) this.first = this.time; if (this.vow) { this.vows |= 1 << this.vow - 1; this.tell("kept", { what: VOWS[this.vow - 1] }); } this.tell("won"); }
  }
  /** Der letzte Schlag gelingt immer */
  finish(strength) { if (this.waiting === "finale") this.fall(Math.max(0, Math.min(2, Math.floor(strength) || 0))); }
  /** Drei Sterne unter 55 Minuten, zwei unter 90. Es zählt nur Zeit, in der gespielt wird. */
  get medal() { return this.time < QUICK[1] ? 3 : this.time < QUICK[0] ? 2 : 1; }
  get score() { return Math.max(1000, Math.round((12000 * (Math.min(LAST, this.firm - 1) + (this.won ? 0 : this.done)) / LAST - this.time * .6) / 10) * 10); }
  /** Von vorn, aber mit dauerhaft mehr Ertrag. Was je verdient wurde, bleibt stehen. what: die Auflage für das nächste Leben, eine aus terms */
  bankrupt(what = "") {
    if (!this.won) return false;
    const { stars, calm, sum, runs, first, scene, mails, vows, terms } = this, vow = terms.includes(what) ? VOWS.indexOf(what) + 1 : 0;
    Object.assign(this, new Works({ saved: { v: 1, sum, runs: runs + 1, first, scene, mails, vow, vows, auto: runs ? this.auto : 1 }, stars, seed: Math.floor(this.random() * 1e9), calm }));
    this.tell("bankrupt", { runs: this.runs });
    return true;
  }
  /** Geld auf einmal. Von der Firma geht dabei höchstens so viel ab, dass der letzte Bissen übrig bleibt: Den will man sehen. Zählt nicht zu sum, sonst überholt ein liegen gebliebenes Gerät das andere. */
  grant(much) { this.cash(much); this.eaten = Math.max(this.eaten, Math.min(this.whole * NEARLY, this.eaten + much)); return much; }
  /** Während niemand da war: halb so schnell, höchstens acht Stunden. Unsinn zählt nicht. */
  away(seconds) {
    const time = Number.isFinite(seconds) ? Math.max(0, Math.min(AWAY, seconds)) : 0;
    this.ready = (this.ready || [0, 0, 0]).map(left => Math.max(0, left - time));
    return { time, much: this.grant(this.flow * (this.agreed("home") ? 1 : DOZE) * time) };
  }
  /** Der echte Filter hat n Spammails gefressen -> so viele zählen, und so viel gab es dafür. Mitgezählt werden alle. */
  feed(n) {
    const all = Math.max(0, Math.min(1e9, Math.floor(n) || 0)), took = Math.min(MAILS, all);
    this.mails = Math.min(1e9, this.mails + all);
    return { all, took, much: this.grant(this.flow * MAIL * took) };
  }

  // --- Kaufen ---
  /** many: so viele auf einmal, oder so viele, wie gehen (Infinity) */
  buy(i, many = 1) {
    if (!(i >= 0 && i < this.known)) return false;
    const n = many === Infinity ? this.most(i) : many, price = this.price(i, n), old = this.staff[i];
    if (n < 1 || this.money < price || n > this.room(i)) return false;
    this.money -= price;
    this.staff[i] += n;
    this.bought = this.clock;
    if (this.is("copies")) { this.copies += n; const free = Math.min(this.room(i), Math.floor(this.copies / 5)); this.copies %= 5; if (free) { this.staff[i] += free; this.tell("copy", { who: i, free }); } }
    this.tell("buy", { who: i, from: old, to: this.staff[i] });
    return true;
  }
  build(id) {
    const one = this.offers.find(offer => offer.id === id);
    if (!one || this.money < one.price) return false;
    this.money -= one.price;
    if (one.kind === "staff") this.tier[one.of]++; else this.extra[one.of] = 1;
    this.tell("build", { ...one, what: one.kind });
    return true;
  }
  cast(spell) {
    const i = SPELLS.indexOf(spell);
    if (i < 0 || this.waiting || !this.able(spell) || this.ready?.[i] > 0) return false;
    this.waiting = spell;
    return true;
  }
  /** strength 0 bis 2, aus dem Minispiel */
  release(strength) {
    const spell = this.waiting, i = SPELLS.indexOf(spell);
    if (i < 0) return;
    this.waiting = null;
    this.ready[i] = REST[i] * (this.did("hands") ? RESTED : 1) * (this.agreed("home") ? HOMELY : 1);
    this.tell("cast", { spell, strength });
    if (spell === "IDLE") this.idle = [8, 12, 16][strength];
    if (spell === "SEARCH") for (let n = 0; n < 1 + strength; n++) this.bait(false, n);
    if (spell === "EXPUNGE") { this.block = this.dull = this.memo = null; this.leak = 0; this.pile(.4); this.earn(this.flow * [5, 9, 14][strength]); }
  }

  // --- Klicken ---
  get point() { return this.at || this.aim; }
  hold(on) { if (on) this.held = true; else if (this.held) { this.held = false; this.coast = COAST; } }
  over([x, y], [a, b], far) { return Math.hypot(x - a, y - b) < far; }
  /** Der Link zählt nur, wenn jemand wirklich zielt: mit Finger, Maus oder Pfeiltasten */
  get onLink() { return Boolean(this.at || this.clock - this.steered < 5) && this.over(this.point, this.link, LINK); }
  steer(x, y) { this.at = null; this.steered = this.clock; this.aim = [Math.max(150, Math.min(WIDE - 150, this.aim[0] + x)), Math.max(130, Math.min(400, this.aim[1] + y))]; }
  /** Ein eigener Klick. auto: weil gehalten wird */
  press(auto = false) {
    if (this.waiting || !auto && this.clock - this.last < HASTE) return false;
    const { point } = this, [x, y] = point;
    if (!auto) {
      this.wait = 1 / PACE;
      const one = this.things.findLast(one => !one.gone && Math.abs(one.x - x) < one.wide && Math.abs(one.y - y) < one.high);
      if (one) { this.grab(one); return true; }
    }
    this.last = this.clock;
    if (this.sworn("hands") && this.show?.way !== "rush") return false;
    if (!this.over(point, this.spot, BIG + 14)) return false;
    const spot = this.onLink, much = this.hand * this.boost * (spot ? 3 : 1);
    if (spot) { this.pile(.03); if (!auto) this.rave(); }
    this.tell("bite", { x, y, much, spot });
    this.earn(much);
    if (this.show?.way === "rush") this.catch_({ x, y });
    return true;
  }
  /** Wer den Link schnell hintereinander selbst trifft, kommt in den Klickrausch */
  rave() {
    if (this.rested > 0) return;
    this.hits = [...this.hits, this.clock].filter(when => this.clock - when < WITHIN);
    if (this.hits.length < STREAK) return;
    this.hits = [];
    this.frenzy = FRENZY; this.rested = FRENZY + BREATH;
    this.tell("frenzy");
  }
  pile(more) { this.heap = Math.max(0, Math.min(1, this.heap + more)); }
  /** Etwas, das durchs Bild fliegt */
  grab(one) {
    one.gone = true;
    if (one.kind === "gold") this.turbo = Math.max(this.turbo, this.gild);
    if (one.kind === "fake") this.leak = 8;
    if (one.kind === "letter") this.pile(-.5);
    if (one.kind === "prop") { this.catch_(one); return; }
    if (one.kind === "thief") { const much = this.flow * FOUND * this.treat; this.tell("caught", { ...one, much }); this.earn(much); return; }
    this.tell(one.kind, one);
  }
  /** Mit der Taste S: was am längsten im Bild ist und sich lohnt */
  snatch() { const one = this.things.find(({ kind, gone, x }) => !gone && ["gold", "prop", "thief"].includes(kind) && x > -60 && x < WIDE + 60); if (one) this.grab(one); return Boolean(one); }

  // --- Was sich bewegt ---
  move(dt) {
    this.angle += dt * (.35 + .015 * this.firm);
    this.link = [this.spot[0] + Math.cos(this.angle) * 74, this.spot[1] + Math.sin(this.angle * 1.7) * 62];
  }
  spawn(kind, more) { const one = { id: ++this.ids, kind, age: 0, gone: false, n: Math.floor(this.random() * 1e6), ...more }; this.things.push(one); this.tell("spawn", { ...one, what: kind }); return one; }
  bait(fake, late = 0) { const way = this.random() < .5 ? 1 : -1, fast = this.calm ? 80 : 90 + this.random() * 25; this.spawn(fake ? "fake" : "gold", { x: way > 0 ? -130 - late * 280 : WIDE + 130 + late * 280, y: 116 + this.random() * 18, vx: way * fast, wide: 128, high: 40 }); }
  fly(dt) {
    if (this.clock > this.nextGold) { if (!this.sworn("hands")) this.bait(false); this.nextGold = this.clock + (21 + this.random() * 8) * (this.agreed("front") ? FRONT : 1) * (this.sale ? SALE[+(this.floor === FLOORS - 1)] : 1); }
    if (this.clock > this.nextFake) { if (this.has("fake")) this.bait(true); this.nextFake = this.clock + 60 + this.random() * 40; }
    if (this.clock > this.nextLetter && this.has("letter")) {
      const way = this.random() < .5 ? 1 : -1;
      this.spawn("letter", { x: way > 0 ? -50 : WIDE + 50, y: HOME[1] - 40 + this.random() * 80, vx: way * 130, wide: 40, high: 36 });
      this.nextLetter = this.clock + 55 + this.random() * 30;
    }
    if (this.clock > this.nextThief) {
      if (this.firm >= SINCE.soup && this.soup < SOUP && !this.show) { const way = this.random() < .5 ? 1 : -1; this.spawn("thief", { x: way > 0 ? -50 : WIDE + 50, y: 446, vx: way * 125, wide: 44, high: 46 }); }
      this.nextThief = this.clock + 22 + this.random() * 10;
    }
    for (const one of this.things) {
      one.age += dt;
      one.x += one.vx * dt;
      if (one.kind === "prop") {
        if (this.show?.way === "fall") { one.y += one.vy * dt; one.vy += DROP * dt; }
        if (!one.gone && this.held && this.at && one.age > .15 && Math.hypot(this.at[0] - one.x, this.at[1] - one.y) < HALF) this.grab(one);   // drüberwischen gilt auch
        if (!this.show || one.age > one.life) one.gone = true;
        continue;
      }
      if (one.kind === "letter" && !one.gone && this.held && Math.abs(one.x - this.point[0]) < one.wide && this.over(this.point, this.spot, BIG + 14)) this.grab(one);   // loslassen, wenn der Brief über die Firma zieht
      if (one.kind === "fake" && !one.gone && one.n % 2 && this.staff[2] && one.age > 1.5) { one.gone = true; this.tell("shred", one); }   // der Schredder frisst jeden zweiten Reinfall
      if (one.gone || !(one.vx > 0 ? one.x > WIDE + 140 : one.x < -140)) continue;
      one.gone = true;
      if (one.kind === "letter") { const much = this.flow * PRIZE * this.treat; this.tell("post", { ...one, much }); this.earn(much); }
      if (one.kind === "thief") {
        this.soup++;
        this.tell("soup", { x: one.x, full: this.soup === SOUP });
        if (this.soup === SOUP) { this.turbo = Math.max(this.turbo, 10); this.pile(.5); }
      }
    }
    this.things = this.things.filter(one => !one.gone);
  }

  // --- Großereignisse ---
  begin() {
    const [way, want] = SHOWS[this.name];
    this.due = false;
    this.show = { name: this.name, way, want, got: 0, until: this.clock + SHOWTIME, next: this.clock + 1.2 };
    this.tell("show", { name: this.name });
  }
  /** Einer mehr */
  catch_({ x, y }) {
    const { show } = this;
    if (!show || show.got >= show.want) return;
    const much = this.flow * this.treat * CATCH * (show.way === "rush" ? 10 / show.want : 1);
    show.got++;
    this.tell("prop", { name: show.name, x, y, much, got: show.got });
    this.earn(much);
    if (this.show === show && show.got === show.want) this.close();
  }
  close() {
    const { name, got, want } = this.show, won = got >= want, much = won ? this.flow * this.treat * ALLOF : 0;
    this.show = null;
    if (won) this.pile(.5);
    this.tell("shown", { name, got, want, won, much });
    this.earn(much);
  }
  /** Bringt heraus, was es zu erwischen gibt */
  stage(show) {
    if (this.clock > show.until) { this.close(); return; }
    if (show.way === "rush" || this.clock < show.next || show.until - this.clock < 1.6) return;
    show.next = this.clock + EVERY[show.way] * (.75 + this.random() * .5);
    const way = this.random() < .5 ? 1 : -1, [x, y] = HOME, prop = { name: show.name, wide: HALF, high: HALF, vx: 0 };
    if (show.way === "pop") this.spawn("prop", { ...prop, x: 90 + this.random() * 420, y: 150 + this.random() * 310, life: 2.4 });
    if (show.way === "fall") this.spawn("prop", { ...prop, x, y: y - 40, vx: way * (70 + this.random() * 130), vy: -(300 + this.random() * 130), life: 1.75 });
    if (show.way === "swarm") this.spawn("prop", { ...prop, x: way > 0 ? -50 : WIDE + 50, y: 330 + this.random() * 130, vx: way * (170 + this.random() * 60), life: 3.8 });
  }

  // --- Die Firma wehrt sich ---
  learn() {
    const { block, memo } = this;
    if (block && this.clock > block.until) { this.block = null; this.tell("over", { trick: block.kind }); }
    if (this.dull && this.clock > this.dull.until) this.dull = null;
    if (this.show) { this.stage(this.show); this.nextMemo = Math.max(this.nextMemo, this.clock + 12); return; }
    if (this.due && !block && !memo) { if (SHOWS[this.name]) { this.begin(); return; } this.due = false; }
    if (memo && this.clock > memo.at) { this.memo = null; this.strike(memo.trick, memo.who); return; }
    if (memo || this.block || this.clock < this.nextMemo) return;
    this.nextMemo = this.clock + AGAIN + this.random() * 25;
    const ready = Object.keys(TRICKS).filter(name => this.has(name) && name !== this.trick);
    if (!ready.length) return;
    // Gegen die Sorte, die am meisten schafft, geht es. Oma ist unaufhaltsam.
    const { rates } = this, who = rates.reduce((top, rate, i) => i && rate > rates[top] ? i : top, 1), fresh = ready.find(name => SINCE[name] === this.firm && !this.runs && this.done < .5);
    this.trick = fresh || ready[Math.floor(this.random() * ready.length)];
    this.memo = { trick: this.trick, who, at: this.clock + WARN };
    this.tell("memo", this.memo);
  }
  strike(trick, who) {
    const until = this.clock + TRICKS[trick];
    if (trick === "price") this.dull = { who, until };
    if (trick === "cookie") this.block = { kind: trick, until, flip: this.random() < .5 };
    if (trick === "decoy") this.block = { kind: trick, until, real: Math.floor(this.random() * 4), shut: 0, gone: [] };
    if (trick === "captcha") { const want = new Set(); while (want.size < 2) want.add(Math.floor(this.random() * 6)); this.block = { kind: trick, until, who, want, got: new Set(), shut: 0, n: Math.floor(this.random() * 1e6) }; }
    this.tell("strike", { trick, who });
  }
  /** Eine Antwort auf das, was gerade im Weg steht -> richtig? */
  answer(i) {
    const { block } = this;
    if (!block || block.shut > this.clock) return false;
    let right = true;
    if (block.kind === "cookie") { right = i === 0; this.block = null; if (!right) this.leak = 20; }   // 0: ablehnen. Annehmen bringt sofort mehr und kostet danach
    if (block.kind === "decoy") { right = i === block.real; if (right) this.block = null; else block.gone.push(i); }
    if (block.want) { right = block.want.has(i); if (right) block.got.add(i); if (block.got.size === block.want.size) this.block = null; }
    const much = this.block ? 0 : this.flow * this.treat * (right ? PRIZE : 12);
    if (this.block && !right) block.shut = this.clock + 1;
    this.tell("answer", { trick: block.kind, right, i, much, open: Boolean(this.block) });
    this.earn(much);
    return right;
  }
}
