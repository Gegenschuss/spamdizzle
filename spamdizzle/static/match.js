// Dosenrausch, die Regeln: ohne Bild und Ton, deshalb lassen sie sich auch ohne Browser prüfen (tests/test_match.mjs).
//
// Jeder Zug liefert eine Liste von Schritten, die game.js nacheinander zeigt. Das Spielfeld selbst ist da schon fertig.

export const SIZE = 8, CELLS = SIZE * SIZE, KINDS = 6;
/** Ab welchem Level es einen Zauber gibt. Am Anfang reicht es, drei in eine Reihe zu bringen. */
export const SINCE = { expunge: 4, search: 7, sort: 10, move: 14, store: 18, idle: 22 };
export const SPELLS = Object.keys(SINCE), known = reached => SPELLS.filter(name => SINCE[name] <= reached);
/** Ab wann „Nur noch heute!“ und das Unverdauliche mitspielen, wie viele Züge ein Angebot liegen bleibt und was es kostet, wenn es abläuft */
export const OFFERS = 19, SOLID = 26, HURRY = 9, PRICE = 2;
/** Ab Level LEARNS lernt Dieter mit: Nach NEED Reihen derselben Sorte holt sich Dieter alle davon allein. Ab Level DEAR liegt Omas Brief
 * dazwischen. Grenzt der Brief dabei an die Beute, geht er mit unter, und das kostet SLIP Züge. Unten im Eingang ist er sicher und bringt einen. */
export const LEARNS = 3, NEED = 4, DEAR = 8, SLIP = 2;
/** Ab Level SUSPECT setzt man eine Sorte auf den Filter: Davon reicht eine Reihe weniger, Ketten zählen mit, und der Fang gilt doppelt.
 * Dafür ist Dieter dann übereifrig: Geht Omas Brief mit unter, kostet das einen Zug mehr. Haben aber nur Ketten die letzte Reihe gebracht, konnte niemand
 * etwas dafür, und der Brief bleibt liegen. REFILTERS mal je Level lässt sich umstempeln, das kostet nichts. */
export const SUSPECT = 5, REFILTERS = 2;
/** Endlos gibt es nur ein Zügekonto: womit es losgeht, und was jede weitere Runde dazulegt. Was übrig bleibt, geht mit.
 * Gemessen: Ein mittlerer Testspieler kommt so in Runde 6 bis 7, ein starker in Runde 11 bis 13. */
export const START = 30, supply = round => Math.max(7, 18 - Math.floor(round / 2)), CASTS = 3;
/** Ab Level SHAPED hat jedes zweite Feld eine Form: offener Umschlag, Sanduhr, zwei Fächer, Dosenrand, Anhang, Warteschlange.
 * Was fällt, rutscht hinter den Lücken durch, sonst sind sie wie Wände. */
export const SHAPED = 13;
/** Ab hier klebt manche Sülze doppelt */
export const THICK = 13;
const SHAPES = ["###..### ##....## #......#", "  #......# ##....## ##....## #......#", "...#.... ...#.... ...#.... ...#.... ...#....", "##....## #......#     #......# ##....##", "   ..####.. ..####..", "   .######."]
  .map(rows => rows.split(" ").flatMap((line, y) => [...line].flatMap((one, x) => one === "#" ? [y * SIZE + x] : [])));
/** Zwei Aufgaben, die sich ab Level TWIST mit den alten abwechseln: alle Briefe von Oma nach unten bringen, oder Kalorien sammeln, egal womit.
 * Die Endgegner danach haben jeder eine eigene Gemeinheit: Der eine legt Einwilligungen hin, die nach CONSENT Zügen als erteilt gelten und ihn um
 * HEAL Kalorien heilen. Fünf und nicht sechs, sonst fiele das immer mit dem nächsten Angriff zusammen, und niemand bekäme es mit. Der andere drückt
 * „Allen antworten“: Dann leitet sich jede Spammail auf dem Feld auf einmal weiter. An Spam verdirbt er sich nicht mehr den Magen, sonst wäre das ein Geschenk. */
export const TWIST = 21, CONSENT = 5, HEAL = 600;
const CROWDED = 26;   // so viele Spammails und Ketten höchstens, sonst ginge irgendwann gar nichts mehr
const row = at => Math.floor(at / SIZE), col = at => at % SIZE;
export const near = (a, b) => Math.abs(row(a) - row(b)) + Math.abs(col(a) - col(b)) === 1;

/** Ein Würfel, der mit demselben Startwert immer dasselbe wirft */
export function dice(seed) {
  return () => {
    seed = seed + 0x6d2b79f5 | 0;
    let x = Math.imul(seed ^ seed >>> 15, 1 | seed);
    x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x;
    return ((x ^ x >>> 14) >>> 0) / 4294967296;
  };
}

const LAST = 36;   // das letzte Level der Geschichte, danach geht es endlos weiter
/** Was in Level n zu tun ist. Bis zum ersten Endgegner kommt alles einzeln dazu. Danach wechseln sich sechs Sorten ab, die letzte ist
 * immer die schwerste, und nach und nach mischt sich etwas Neues darunter. Jedes zwölfte Level ist ein Endgegner. Ab LAST wird es Runde
 * für Runde schwerer, bis nichts mehr geht.
 * eat: [[Sorte, Anzahl]], spam: Spammails, aspic und locks: Anzahl der Felder, offers: Angebote, die herunterzählen,
 * solid: Unverdauliches, das unten hinaus muss, letters: Briefe von Oma, die unten ankommen müssen, calories: Kalorien, egal womit,
 * boss: wie viele Kalorien der Endgegner aushält, trick: seine eigene Gemeinheit,
 * stars: ab wie vielen Kalorien es zwei und drei Sterne gibt */
export function level(n) {
  const kind = (n - 1) % 6, late = Math.max(0, n - LAST), hard = late ? .5 + late * .05 : Math.max(.1, .4 + (n - 13) * .019), first = (n * 5 + Math.floor((n - 1) / 6)) % KINDS;
  const grow = (easy, tough) => Math.round(easy + (tough - easy) * hard), eat = (count, many) => Array.from({ length: count }, (_, i) => [(first + i * 2 + (i > 2)) % (n < 3 ? KINDS - 1 : KINDS), many]);
  const offers = n >= OFFERS, solid = n >= SOLID, twist = n >= TWIST && Math.floor((n - 1) / 6) % 2 > 0, plan = n < 12 ? [
    { moves: 13, eat: eat(2, 12) },
    { moves: 14, spam: 7 },
    { moves: 13, eat: eat(2, 15) },
    { moves: 13, locks: 6, eat: eat(1, 14) },
    { moves: 12, spam: 10 },
    { moves: 12, aspic: 12 },
    { moves: 13, spam: 7, eat: eat(2, 14) },
    { moves: 13, locks: 8, eat: eat(1, 18) },
    { moves: 16, aspic: 15 },
    { moves: 14, locks: 7, spam: 8 },
    { moves: 17, aspic: 11, locks: 5, spam: 6 },
  ][n - 1] : [
    offers ? { moves: 19, offers: grow(3, 6), eat: eat(1, grow(12, 17)) } : { moves: 15, eat: eat(2, grow(15, 20)) },
    solid ? { moves: 22, solid: n > SOLID ? 3 : 2, eat: eat(1, grow(8, 15)) } : { moves: 16, spam: grow(9, 19) },
    twist ? { moves: 18, letters: grow(2, 3.4) } : { moves: 20, aspic: grow(14, 22) },
    solid ? { moves: 18, locks: grow(5, 8), solid: 2 } : offers ? { moves: 18, locks: grow(5, 8), offers: grow(3, 6) } : { moves: 16, locks: grow(6, 11), eat: eat(1, grow(16, 24)) },
    twist ? { moves: 16, calories: 100 * grow(50, 62) } : { moves: 18, spam: grow(7, 13), eat: eat(2, grow(14, 20)) },
    solid ? { moves: 22, aspic: grow(8, 12), offers: 3, solid: 2 } : offers ? { moves: 20, aspic: grow(10, 15), offers: 3, spam: grow(5, 9) } : { moves: 21, aspic: grow(12, 18), locks: grow(5, 8), spam: grow(6, 11) },
  ][kind], ease = late ? 2 - Math.floor(late / 3) : 0, boss = late || n % 12 ? null : { moves: 21, eat: [], spam: 0, aspic: 0, locks: 0, offers: 0, solid: 0, letters: 0, calories: 0, dear: true, trick: { 24: "consent", 36: "reply" }[n] || "", boss: 100 * grow(96, 142), stars: [100 * grow(122, 170), 100 * grow(180, 240)].map(least => n === 24 || n === 36 ? Math.round(least * 1.15 / 100) * 100 : least) };
  const shape = n < SHAPED || n % 2 === 0 ? -1 : (n - SHAPED) / 2 % SHAPES.length;
  plan.moves += Math.max(-8, ease) + (shape < 0 ? 0 : [1, 0, 1, 1, 4, 1][shape]);   // endlos beginnt gemütlich und wird knapp, und wo Felder fehlen, braucht es mehr
  if (shape === 4 && plan.aspic) plan.aspic = Math.round(plan.aspic * .8);   // um den Anhang herum kommt man schlecht heran
  for (const [what, most] of [["aspic", shape < 0 ? 60 : 48], ["locks", 20], ["offers", 20]]) if (plan[what] > most) plan[what] = most;   // mehr passt nicht aufs Brett, und das Austeilen fände kein Ende
  // Gemessen: Zwei Sterne holen vier von fünf mittelguten Siegen, drei jeder dritte. Sülze bringt je Zug mehr, Unverdauliches weniger.
  const rate = plan.letters ? [340, 480] : plan.solid ? plan.aspic ? [410, 620] : [330, 500] : plan.aspic && !plan.locks && !plan.spam && !plan.offers ? [540, 820] : [390, 670];
  return { number: n, shape, holes: SHAPES[shape] || [], kinds: n < 3 ? KINDS - 1 : KINDS, eat: [], spam: 0, aspic: 0, locks: 0, offers: 0, solid: 0, letters: 0, calories: 0, boss: 0, trick: "", dear: n >= DEAR && !plan.solid, stars: rate.map(each => Math.round(plan.moves * each * (shape < 0 ? 1 : .84) / 10) * 10), ...plan.calories && { stars: [1.35, 1.95].map(more => Math.round(plan.calories * more / 10) * 10) }, ...plan, ...boss };
}

export class Match {
  /** patience: wie oft dieses Level schon danebenging. Mit jedem Mal hilft das Spiel mehr, höchstens viermal. Damit sich Verlieren nicht
   * lohnt, zählen die Kalorien dann entsprechend weniger, siehe earn(). */
  constructor(goal, random = Math.random, patience = 0) {
    this.goal = goal;
    this.random = random;
    this.patience = Math.min(4, patience);
    this.turns = 0;
    this.luck = 0;   // wie sehr der Nachschub gerade hilft (bis 1) oder stört (bis -1), siehe steer()
    this.ids = 0;
    this.moves = goal.moves;
    this.score = 0;
    this.eaten = Array(KINDS).fill(0);
    this.mails = 0;   // gefressene Spammails
    this.hurt = 0;    // was der Endgegner schon abbekommen hat
    this.caught = 0;  // Angebote, die rechtzeitig weg waren
    this.passed = 0;  // Unverdauliches, das unten angekommen ist
    this.homed = 0;   // Omas Briefe, die unten angekommen sind
    this.full = 0;    // alle Kalorien, auch die, die nach Niederlagen nicht für die Sterne zählen
    this.taught = Array(KINDS).fill(0);   // wie oft es jede Sorte schon zu üben gab
    this.suspect = -1;   // welche Sorte auf dem Filter steht
    this.refilters = REFILTERS;
    this.mercy = false;   // Omas Segen aus der Kantine: Der Irrtum kostet nichts
    do this.lay(); while (this.count("locked") < goal.locks || this.possible().length < 3);
    this.whole = this.todo();
    this.sticky = this.left().aspic * 1.6;
    this.steer();
  }

  /** Spielt aus dem Zügekonto statt mit eigenen Zügen, siehe START. Kalorien laufen weiter. */
  carry(moves, score = 0) {
    Object.assign(this, { purse: true, moves, score });
    this.steer();
  }

  lay() {
    const { goal } = this;
    this.cells = [];
    for (let at = 0; at < CELLS; at++) do this.cells[at] = this.fresh(); while (this.line(at).length);
    for (const at of goal.holes) this.cells[at] = { ...this.fresh(), kind: -1, wall: true };
    if (goal.solid) for (const x of this.mixed([...Array(SIZE).keys()]).slice(0, 2)) this.cells[x + SIZE * Math.min(4, this.patience)] = { ...this.fresh(), kind: -1, solid: true };   // nach jeder Niederlage eine Reihe tiefer
    if (goal.letters) for (const x of this.mixed([...Array(SIZE).keys()]).slice(0, Math.min(3, goal.letters))) this.cells[x + SIZE * Math.min(2, 1 + this.patience)] = this.letter();
    else if (goal.dear) { const at = this.plain().find(at => row(at) === 1 || row(at) === 2); this.cells[at] = this.letter(); }
    for (const at of this.plain().slice(0, Math.min(goal.spam, 4))) this.cells[at] = { ...this.cells[at], kind: -1, spam: true };
    for (const at of this.plain().slice(0, goal.locks)) this.cells[at].locked = true;
    if (goal.offers) this.plain().slice(0, 2).forEach((at, i) => { this.cells[at].timer = HURRY + i * 2; });
    // Sülze liegt als Klumpen in der Mitte
    const heart = at => Math.abs(row(at) - 3.5) + Math.abs(col(at) - 3.5) * .8;
    this.aspic = Array(CELLS).fill(0);
    for (const at of this.mixed().filter(at => !this.cells[at].wall).sort((a, b) => heart(a) - heart(b)).slice(0, goal.aspic)) this.aspic[at] = goal.number >= THICK && this.random() < .3 ? 2 : 1;
  }

  pick(list) { return list[Math.floor(this.random() * list.length)]; }
  mixed(list = [...this.cells.keys()]) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }
  get crowded() { return this.count("spam") + this.count("locked") >= CROWDED; }
  count(what) { return this.cells.filter(cell => cell?.[what]).length; }
  fresh() { return { id: ++this.ids, kind: Math.floor(this.random() * this.goal.kinds), power: "", locked: false, spam: false, timer: 0, solid: false, dear: false, wall: false }; }
  /** Omas Brief lässt sich schieben und fällt wie Unverdauliches */
  letter() { return { ...this.fresh(), kind: -1, solid: true, dear: true }; }
  /** Was von oben auf dieses Feld nachkommt, solange noch etwas bestellt ist */
  delivery(at) {
    const cell = this.fresh(), { goal } = this, solids = goal.solid && this.count("solid"), offers = goal.offers && this.count("timer"), here = this.count("spam");
    if (row(at) === 0 && solids + this.passed < goal.solid && (!solids || solids < 2 && this.random() < .2)) return { ...cell, kind: -1, solid: true };
    if (goal.letters && row(at) === 0 && this.count("dear") < Math.min(3, goal.letters - this.homed) && this.random() < .3) return this.letter();
    if (goal.dear && !goal.letters && row(at) === 0 && !this.count("dear") && this.random() < .1) return this.letter();
    if (offers + this.caught < goal.offers && (!offers || offers < 3 && this.random() < .08)) return { ...cell, timer: HURRY };
    return here + this.mails < this.goal.spam && (!here || here < 5 && this.random() < .07) ? { ...cell, kind: -1, spam: true } : cell;
  }

  /** Die Reihen aus mindestens drei gleichen, in denen dieses Feld liegt. */
  line(at) {
    const { kind } = this.cells[at], out = [];
    if (kind < 0) return out;
    for (const [step, place] of [[1, col], [SIZE, row]]) {
      const run = [at];
      for (let i = at - step, left = place(at); left > 0 && this.cells[i]?.kind === kind; i -= step, left--) run.unshift(i);
      for (let i = at + step, left = SIZE - 1 - place(at); left > 0 && this.cells[i]?.kind === kind; i += step, left--) run.push(i);
      if (run.length > 2) out.push(run);
    }
    return out;
  }

  /** Alles, was gerade zusammenpasst: [{ cells, power, at }]. Vier in einer Reihe und mehr hinterlassen ein Zauberteil. */
  groups(prefer = []) {
    const out = [], seen = new Set();
    for (let at = 0; at < CELLS; at++) {
      if (!this.cells[at] || seen.has(at) || !this.line(at).length) continue;
      const cells = new Set([at]), runs = new Map();
      for (const one of cells) for (const run of this.line(one)) { runs.set(run[0] + "-" + run.at(-1), run); for (const i of run) cells.add(i); }   // cells wächst dabei
      for (const one of cells) seen.add(one);
      const longest = [...runs.values()].sort((a, b) => b.length - a.length)[0], corner = [...cells].find(one => this.line(one).length > 1);
      const power = longest.length > 4 ? "all" : corner !== undefined ? "bomb" : longest.length > 3 ? longest[1] - longest[0] === 1 ? "col" : "row" : "";
      const free = one => !this.cells[one].locked && !this.cells[one].power;
      const place = [prefer.find(one => cells.has(one)), corner, longest[Math.floor(longest.length / 2)], ...cells].find(one => one !== undefined && free(one));
      out.push({ cells: [...cells], power: place === undefined ? "" : power, at: place });
    }
    return out;
  }

  /** Alle Züge, die etwas bringen, die besten zuerst: [[a, b, Wert]] */
  possible() {
    const out = [];
    for (let a = 0; a < CELLS; a++) for (const b of [col(a) < SIZE - 1 ? a + 1 : -1, a + SIZE]) {
      const one = this.cells[a], two = this.cells[b];
      if (!one || !two || one.locked || two.locked || one.spam || two.spam || one.wall || two.wall) continue;
      let value = !this.mixes(one, two) ? 0 : one.power && two.power ? 30 : 20;
      if (!value && one.kind !== two.kind) {
        [this.cells[a], this.cells[b]] = [two, one];
        const hit = new Set([...this.line(a), ...this.line(b)].flat());
        if (hit.size) value = [...hit].reduce((sum, at) => sum + 1 + this.worth(at), 0);
        [this.cells[a], this.cells[b]] = [one, two];
      }
      if (value) out.push([a, b, value]);
    }
    return out.sort((a, b) => b[2] - a[2]);
  }
  /** Dazu das Schieben: Unverdauliches rückt auch dann ein Feld weiter, wenn nichts zusammenpasst */
  hints() {
    const down = this.cells.flatMap((cell, a) => { const under = this.cells[a + SIZE]; return cell.solid && (!cell.dear || this.goal.letters) && under && !under.locked && !under.spam && !under.solid && !under.wall ? [[a, a + SIZE, row(a) > 4 ? 7 : 5]] : []; });
    return [...this.possible(), ...down].sort((a, b) => b[2] - a[2]);
  }

  /** Zwei Zauberteile, oder das bunte mit irgendeinem, das sich fressen lässt */
  mixes(one, two) { return one.power && two.power || (one.power === "all" || two.power === "all") && !one.solid && !two.solid; }

  /** Wie sehr es dem Ziel dient, dieses Feld abzuräumen */
  worth(at) {
    const { kind, power, locked, timer } = this.cells[at], beside = this.beside(at).filter(i => this.cells[i]?.spam || this.cells[i]?.locked).length;
    let above = 0;
    if (this.goal.solid || this.goal.letters) for (let i = at - SIZE; i >= 0; i -= SIZE) if (this.cells[i]?.solid) above += 3;
    return (power ? 4 : 0) + (this.aspic[at] || locked ? 3 : 0) + (timer ? timer < 4 ? 6 : 3 : 0) + above + beside * 2 + (this.goal.eat.some(([one, many]) => one === kind && this.eaten[one] < many) ? 1 : 0);
  }

  beside(at) { return [at - SIZE, at + SIZE, col(at) ? at - 1 : -1, col(at) < SIZE - 1 ? at + 1 : -1].filter(i => i >= 0 && i < CELLS); }

  // --- Ziehen ---

  swap(a, b) {
    const one = this.cells[a], two = this.cells[b];
    if (!one || !two || !near(a, b) || one.wall || two.wall) return [];
    if (one.locked || two.locked || one.spam || two.spam) return [{ what: "refuse", a, b, locked: true }];
    [this.cells[a], this.cells[b]] = [two, one];
    const steps = [{ what: "swap", a, b }], mixed = this.mixes(one, two), here = new Set(this.cells.map(({ id }) => id));
    if (!mixed && one.solid === two.solid && !this.line(a).length && !this.line(b).length) {
      [this.cells[a], this.cells[b]] = [one, two];
      return [{ what: "refuse", a, b, locked: false }];
    }
    this.moves--;
    this.turns++;
    this.steer();
    const before = this.mails, lessons = mixed ? [] : this.groups().map(({ cells }) => this.cells[cells[0]].kind);
    if (mixed) this.mix(steps, a, b);
    this.settle(steps, [b, a]);
    this.learn(steps, lessons);
    if (!this.won) this.tick(steps, here);
    if (this.goal.boss && !this.won && this.turns % 3 === 0) this.attack(steps);
    else if (this.mails === before && !this.won) this.forward(steps);
    return steps;
  }

  /** Nach wie vielen Reihen Dieter eine Sorte kann */
  need(kind) { return kind === this.suspect ? NEED - 1 : NEED; }
  /** Was sich als Verdacht anbietet: das Ziel, sonst wovon gerade am meisten daliegt */
  guess() {
    if (this.goal.eat.length) return this.goal.eat[0][0];
    const often = Array(KINDS).fill(0);
    for (const { kind } of this.cells) if (kind >= 0) often[kind]++;
    return often.indexOf(Math.max(...often));
  }
  /** Mitten im Level eine andere Sorte auf den Filter setzen -> Hat es geklappt? */
  refilter(kind) {
    if (!this.refilters || !(kind >= 0) || kind === this.suspect) return false;
    this.suspect = kind;
    this.refilters--;
    return true;
  }
  /** Dieter merkt sich, was es zu fressen gab, siehe LEARNS */
  learn(steps, lessons) {
    if (this.goal.number < LEARNS || this.won) return;
    const own = new Set(lessons);
    for (const { what, chain, groups = [], gone } of steps) if (what === "clear" && chain > 1) lessons.push(...groups.map(cells => gone.find(({ at }) => at === cells[0])?.kind).filter(kind => kind === this.suspect && kind >= 0));
    if (!lessons.length) return;
    for (const kind of lessons) this.taught[kind]++;
    steps.push({ what: "taught", taught: [...this.taught] });
    for (const kind of new Set(lessons)) {
      if (this.taught[kind] < this.need(kind)) continue;
      this.taught[kind] = 0;
      const cells = [...this.cells.keys()].filter(at => this.cells[at].kind === kind);
      if (!cells.length || this.won) continue;
      const slip = own.has(kind) ? cells.flatMap(at => this.beside(at)).find(at => this.cells[at].dear) : undefined, sure = kind === this.suspect, lost = slip === undefined || this.mercy ? 0 : Math.min(SLIP + sure, Math.max(0, this.moves - 1));   // den letzten Zug frisst der Irrtum nie
      steps.push({ what: "learned", kind, cells, slip, sure, id: this.cells[slip]?.id, lost, taught: [...this.taught] });
      this.moves -= lost;
      if (slip !== undefined) this.cells[slip] = null;
      steps.push(this.clear(cells, 1 + sure), this.fall());
      this.settle(steps);
    }
  }

  /** „Nur noch heute!“: Nach jedem Zug zählen die Angebote herunter, die schon vorher da lagen. Läuft eins ab, kostet das Züge, und zurück bleibt ein gewöhnliches Teil. */
  tick(steps, here) {
    const late = [];
    this.cells.forEach((cell, at) => { if (cell.timer && here.has(cell.id) && !--cell.timer) late.push({ at, id: cell.id }); });
    const healed = this.goal.trick === "consent" ? Math.min(this.hurt, late.length * HEAL) : 0, lost = this.goal.trick === "consent" ? 0 : Math.min(this.moves, late.length * PRICE);
    this.moves -= lost;
    this.hurt -= healed;
    const left = this.cells.flatMap(({ id, timer }) => timer ? [[id, timer]] : []);
    if (late.length || left.length) steps.push({ what: "tick", late, lost, healed, left });
  }

  /** Der Endgegner schlägt zurück: mal mit Spammails, mal mit Kettenbriefen, die späteren auch mit ihrer eigenen Gemeinheit */
  attack(steps) {
    if (this.crowded) return;
    const { trick } = this.goal, turn = this.turns / 3;
    if (trick === "reply" && turn % 2 === 0 && this.reply(steps)) return;
    const how = trick === "consent" ? trick : turn % 2 ? "spam" : "chains", timer = CONSENT, hit = this.plain().slice(0, 2 + (this.goal.number > 12));
    for (const at of hit) this.cells[at] = how === "consent" ? { ...this.cells[at], timer } : how === "chains" ? { ...this.cells[at], locked: true } : { ...this.fresh(), kind: -1, spam: true };
    steps.push({ what: "attack", how, timer, hit: hit.map(at => ({ at, id: this.cells[at].id })) });
    if (!this.possible().length) steps.push(this.shuffle());
  }
  /** „Allen antworten“: Jede Spammail auf dem Feld leitet sich einmal weiter. -> ob es überhaupt eine konnte */
  reply(steps) {
    const hit = [];
    for (const from of this.mixed().filter(at => this.cells[at].spam)) {
      const at = this.crowded ? undefined : this.plain().find(i => near(from, i));
      if (at === undefined) continue;
      this.cells[at] = { ...this.fresh(), kind: -1, spam: true };
      hit.push({ at, id: this.cells[at].id, from });
    }
    if (!hit.length) return false;
    steps.push({ what: "attack", how: "reply", hit });
    if (!this.possible().length) steps.push(this.shuffle());
    return true;
  }

  /** In diesem Zug keine gefressen: Eine Spammail leitet sich selbst weiter und belegt noch ein Feld */
  forward(steps) {
    if (this.crowded || this.goal.spam && this.mails >= this.goal.spam) return;   // ist genug davon gefressen, gibt er auf
    for (const from of this.mixed().filter(at => this.cells[at].spam)) {
      const at = this.plain().find(i => near(from, i));
      if (at === undefined) continue;
      this.cells[at] = { ...this.fresh(), kind: -1, spam: true };
      steps.push({ what: "forward", from, at, id: this.cells[at].id });
      if (!this.possible().length) steps.push(this.shuffle());
      return;
    }
  }

  /** Zwei Zauberteile auf einmal, oder das bunte mit irgendeinem */
  mix(steps, a, b) {
    const powers = [this.cells[a].power, this.cells[b].power], wild = [a, b].find(at => this.cells[at].power === "all"), other = wild === a ? b : a;
    let start = [], reach = null;
    if (powers[0] === "all" && powers[1] === "all") {
      start = this.cells.map((_, at) => at);
      reach = { power: "world", at: b };
    } else if (wild !== undefined) {
      const { kind, power } = this.cells[other];
      start = this.cells.flatMap((cell, at) => cell?.kind === kind ? [at] : []);
      if (power) {
        const made = start.filter(at => !this.cells[at].locked && !this.cells[at].power && !this.cells[at].spam);
        for (const at of made) this.cells[at].power = power === "bomb" ? power : this.pick(["row", "col"]);
        steps.push({ what: "made", from: wild, made: made.map(at => ({ at, power: this.cells[at].power })) });
      }
      reach = { power: "all", at: wild };
    } else if (powers[0] === "bomb" && powers[1] === "bomb") {
      start = this.around(b, 2);
      reach = { power: "blast", at: b };
    } else if (powers.includes("bomb")) {
      start = this.cells.flatMap((_, at) => Math.abs(row(at) - row(b)) < 2 || Math.abs(col(at) - col(b)) < 2 ? [at] : []);
      reach = { power: "cross", at: b, wide: 3 };
    } else {
      start = this.cells.flatMap((_, at) => row(at) === row(b) || col(at) === col(b) ? [at] : []);
      reach = { power: "cross", at: b, wide: 1 };
    }
    for (const at of [a, b]) this.cells[at].power = "";   // beide sind damit verbraucht, sonst zündeten sie noch einmal
    if (wild !== undefined) this.cells[wild].kind = -1;
    steps.push(this.clear([...new Set([a, b, ...start])], 2, [], reach));
    steps.push(this.fall());
  }

  around(at, far, round = false) {
    return this.cells.flatMap((_, i) => {
      const down = Math.abs(row(i) - row(at)), across = Math.abs(col(i) - col(at));
      return (round ? down + across : Math.max(down, across)) <= far ? [i] : [];
    });
  }

  /** Räumt Felder ab. Liegt dort ein Zauberteil, zündet es und nimmt weitere mit. groups: aus welchen Reihen das kommt */
  clear(start, chain, groups = [], reach = null) {
    const wait = at => reach ? Math.max(Math.abs(row(at) - row(reach.at)), Math.abs(col(at) - col(reach.at))) : 0;
    const queue = start.map(at => [at, wait(at)]), gone = [], opened = [], shots = reach ? [{ ...reach, wait: 0, cells: start }] : [], seen = new Set(), aspic = [];
    for (const [at, delay] of queue) {   // queue wächst dabei
      const cell = this.cells[at];
      if (!cell || cell.wall || seen.has(at)) continue;
      seen.add(at);
      if (this.aspic[at]) { this.aspic[at]--; aspic.push(at); }
      if (cell.solid) continue;   // unverdaulich, da hilft auch kein Sprengstoff
      if (cell.locked) { cell.locked = false; opened.push(at); continue; }
      gone.push({ at, id: cell.id, kind: cell.kind, power: cell.power, spam: cell.spam, timer: cell.timer, wait: delay });
      if (cell.timer) this.caught++;
      if (cell.spam) { this.mails++; continue; }
      for (const i of this.beside(at)) if (this.cells[i]?.spam || this.cells[i]?.locked) queue.push([i, delay + 1]);   // wer daneben kaut, frisst sie mit, und Ketten springen auf
      if (!cell.power) continue;
      let cells;
      if (cell.power === "row") cells = this.cells.flatMap((_, i) => row(i) === row(at) ? [i] : []);
      else if (cell.power === "col") cells = this.cells.flatMap((_, i) => col(i) === col(at) ? [i] : []);
      else if (cell.power === "bomb") cells = this.around(at, 1);
      else {
        const often = Array(KINDS).fill(0);
        for (const one of this.cells) if (one?.kind >= 0) often[one.kind]++;
        const most = often.indexOf(Math.max(...often));
        cells = this.cells.flatMap((one, i) => one?.kind === most ? [i] : []);
      }
      shots.push({ power: cell.power, at, wait: delay, cells });
      for (const i of cells) queue.push([i, delay + (cell.power === "all" ? 1 : Math.max(Math.abs(row(i) - row(at)), Math.abs(col(i) - col(at))))]);
    }
    const made = [];
    for (const { at, kind } of gone) { if (kind >= 0) this.eaten[kind]++; this.cells[at] = null; }
    for (const { power, at, cells } of groups) {
      if (!power || !gone.some(one => one.at === at)) continue;
      const { kind } = gone.find(one => one.at === at);
      this.cells[at] = { ...this.fresh(), kind: power === "all" ? -1 : kind, power };
      made.push({ at, id: this.cells[at].id, kind: this.cells[at].kind, power, from: cells });
    }
    const full = (gone.length * 20 + (opened.length + aspic.length) * 40 + made.length * 60 + shots.length * 40 + gone.filter(({ timer }) => timer).length * 60) * chain, points = this.earn(full);
    const hurt = this.goal.boss ? full + (this.goal.trick === "reply" ? 0 : 150) * gone.filter(({ spam }) => spam).length : 0;   // die eigenen Spammails bekommen ihm am schlechtesten
    this.hurt += hurt;
    return { what: "clear", chain, gone, opened, aspic, shots, made, points, hurt, groups: groups.map(({ cells }) => cells) };
  }

  fall() {
    const moved = [], fresh = [];
    for (let x = 0; x < SIZE; x++) {
      const open = this.open(x);   // von unten nach oben
      let i = 0;
      for (const at of open) {
        const cell = this.cells[at], to = open[i];
        if (!cell) continue;
        if (at !== to) { this.cells[to] = cell; this.cells[at] = null; moved.push({ id: cell.id, from: at, to }); }
        i++;
      }
      open.slice(i).forEach((to, n) => fresh.push({ to, high: n + 1 }));
    }
    // Der Nachschub wird mehrmals gewürfelt. Wer zurückliegt, bekommt den besten Wurf, wer vorn liegt, den schlechtesten.
    let picked, best = -Infinity;
    for (let tries = 1 + Math.round(Math.abs(this.luck) * 7); tries > 0; tries--) {
      for (const { to } of fresh) this.cells[to] = null;
      for (const { to } of fresh) this.cells[to] = this.delivery(to);
      const value = this.promise(fresh) * (this.luck < 0 ? -1 : 1);
      if (!picked || value > best) [picked, best] = [fresh.map(({ to }) => this.cells[to]), value];
    }
    fresh.forEach((one, i) => { const { id, kind, spam, timer, solid, dear } = this.cells[one.to] = picked[i]; Object.assign(one, { id, kind, spam, timer, solid, dear }); });
    return { what: "fall", moved, fresh };
  }

  /** Die Felder einer Spalte, auf denen etwas liegen kann, von unten nach oben */
  open(x) { return Array.from({ length: SIZE }, (_, i) => CELLS - SIZE + x - i * SIZE).filter(at => !this.cells[at]?.wall); }

  /** Was dieser Nachschub wert ist: was sofort zusammenpasst und wie gut der nächste Zug werden kann */
  promise(fresh) {
    const [next] = this.possible();
    if (!next) return this.luck < 0 ? 1000 : -1000;   // gar nichts mehr zu ziehen wäre für niemanden schön
    return fresh.reduce((sum, { to }) => sum + (this.line(to).length ? 2 + this.worth(to) : 0), 0) + next[2];
  }

  /** Solange noch etwas zusammenpasst, geht es von allein weiter, und jede Runde zählt mehr */
  settle(steps, prefer = []) {
    let chain = steps.some(({ what }) => what === "clear") ? 1 : 0;
    for (let groups; (groups = this.groups(prefer)).length || this.release(steps); prefer = []) {
      if (groups.length) steps.push(this.clear(groups.flatMap(({ cells }) => cells), ++chain, groups));
      steps.push(this.fall());
    }
    if (!this.possible().length) steps.push(this.shuffle());
    return steps;
  }

  /** Unverdauliches, das ganz unten liegt, geht durch den Ausgang, Omas Brief in den Eingang. -> ob etwas dabei war */
  release(steps) {
    const out = this.cells.flatMap(({ id, solid, dear }, at) => solid && at === this.open(col(at))[0] ? [{ at, id, dear }] : []), gone = out.flatMap(({ at, id, dear }) => dear ? [] : [{ at, id }]), letters = out.filter(({ dear }) => dear);
    for (const { at } of out) this.cells[at] = null;
    if (gone.length) {
      this.passed += gone.length;
      steps.push({ what: "exit", gone, points: this.earn(gone.length * 500) });
    }
    for (const letter of letters) {
      this.homed++;
      const more = this.won ? 0 : 1;   // beim Nachtisch gibt es nichts mehr zu ziehen
      this.moves += more;
      steps.push({ what: "saved", at: letter.at, id: letter.id, more, points: this.earn(500) });
    }
    return out.length > 0;
  }

  /** Unverdauliches bleibt beim Mischen liegen, sonst wäre der halbe Weg umsonst */
  shuffle() {
    const old = [...this.cells], cells = old.filter(({ solid, wall }) => !solid && !wall);
    for (let tries = 0; ; tries++) {
      const mixed = this.mixed(cells);
      this.cells = old.map(cell => cell.solid || cell.wall ? cell : mixed.shift());
      if (tries > 200) for (const at of this.cells.keys()) if (!this.cells[at].power && !this.cells[at].spam && !this.cells[at].solid && !this.cells[at].wall) this.cells[at].kind = Math.floor(this.random() * this.goal.kinds);   // so liegt es ungünstig, dann eben neue
      if (!this.cells.some((_, at) => this.line(at).length) && this.possible().length) break;
      if (tries > 400) for (const cell of this.cells) cell.locked = false;
    }
    return { what: "shuffle", places: this.cells.map(({ id, kind }) => ({ id, kind })) };
  }

  /** Gewöhnliche Teile, aus denen ein Zauberteil werden kann, in zufälliger Folge */
  plain() { return this.mixed().filter(at => { const { power, locked, spam, timer, solid, wall } = this.cells[at]; return !(power || locked || spam || timer || solid || wall); }); }

  // --- Zaubern ---

  /** Kostet keinen Zug. at: das Feld, auf das gezielt wird. strength: 0 schwach, 1 normal, 2 stark, je nachdem, wie das Minispiel davor lief */
  cast(spell, at = 0, strength = 1) {
    if (spell === "idle") { const more = (this.purse ? [1, 3, 4] : [2, 5, 8])[strength]; this.moves += more; return [{ what: "moves", more }]; }
    if (spell === "store") return [this.arm([1, 3, 5][strength])];
    if (spell === "sort") return [this.shuffle(), ...strength ? [this.arm([0, 1, 3][strength])] : []];
    return this.settle([this.clear(this.reach(spell, at, strength), 1, [], { power: spell, at }), this.fall()]);
  }
  /** Macht aus irgendwelchen Teilen Sprengsätze */
  arm(many) {
    const made = this.plain().slice(0, many);
    for (const i of made) this.cells[i].power = this.pick(["row", "col", "bomb"]);
    return { what: "made", from: -1, made: made.map(i => ({ at: i, power: this.cells[i].power })) };
  }
  /** Welche Felder ein Zauber trifft */
  reach(spell, at, strength) {
    if (spell === "expunge") return this.around(at, strength + 1, true);
    const all = [...this.cells.keys()], here = row(at);
    if (spell === "move") return all.filter(i => strength ? row(i) === here || strength > 1 && row(i) === (here < SIZE - 1 ? here + 1 : here - 1) : row(i) === here && col(i) >> 2 === col(at) >> 2);
    const { kind } = this.cells[at], same = all.filter(i => this.cells[i].kind === kind), far = i => Math.abs(row(i) - here) + Math.abs(col(i) - col(at));
    if (!strength) return same.sort((a, b) => far(a) - far(b)).slice(0, Math.ceil(same.length / 2));
    if (strength < 2) return same;
    const many = Array(KINDS).fill(0);   // stark: dazu noch die häufigste andere Sorte
    for (const cell of this.cells) if (cell.kind >= 0 && cell.kind !== kind) many[cell.kind]++;
    const next = many.indexOf(Math.max(...many));
    return all.filter(i => this.cells[i].kind === kind || this.cells[i].kind === next);
  }

  // --- Schummeln ---

  /** Nach jedem Zug: Ist vom Ziel so viel geschafft wie von den Zügen verbraucht? Wer vorn liegt, bekommt es schwerer, wer zurückliegt, leichter. */
  steer() {
    const { goal, turns, moves } = this, rest = this.purse ? Math.max(0, goal.moves - turns) : moves, used = turns / Math.max(1, turns + rest),   // wer im Zügekonto spart, wird dafür nicht bestraft
      done = 1 - this.todo() / this.whole;
    const sticky = (goal.locks * 1.6 + this.sticky) / this.whole, due = used + sticky * (1 - used - (1 - used) ** 3);   // Sülze und Ketten gehen anfangs flott, die letzten dauern
    this.luck = moves < 3 && done > .75 ? 1 : Math.max(-.8, Math.min(1, (due - done) * 2.5 + this.patience * .2));
  }
  todo() {
    const { eat, aspic, locks, spam, offers, solid, letters, calories, boss } = this.left(), way = this.cells.flatMap((cell, at) => cell.solid && (!cell.dear || letters) ? [2 + SIZE - row(at)] : []);
    return eat.reduce((sum, [, many]) => sum + many, 0) + (aspic + locks + spam) * 1.6 + offers * 3 + way.reduce((sum, far) => sum + far, (solid + letters - way.length) * 10) + (boss + calories) / 200;
  }

  // --- Ziel ---

  left() {
    return { eat: this.goal.eat.map(([kind, many]) => [kind, Math.max(0, many - this.eaten[kind])]), aspic: this.aspic.reduce((all, one) => all + one, 0),
      locks: this.goal.locks ? this.count("locked") : 0, spam: Math.max(0, this.goal.spam - this.mails),
      offers: Math.max(0, this.goal.offers - this.caught), solid: Math.max(0, this.goal.solid - this.passed), letters: Math.max(0, this.goal.letters - this.homed), calories: Math.max(0, this.goal.calories - this.full), boss: Math.max(0, this.goal.boss - this.hurt) };
  }
  get won() {
    const { eat, aspic, locks, spam, offers, solid, letters, calories, boss } = this.left();
    return !aspic && !locks && !spam && !offers && !solid && !letters && !calories && !boss && eat.every(([, many]) => !many);
  }
  /** Schreibt Kalorien gut. -> wie viele davon zählen */
  earn(points) {
    const counts = Math.round(points / (1 + this.patience * .1) / 10) * 10;
    this.score += counts;
    this.full += points;
    return counts;
  }
  /** Umkehrung von earn(), für die Anzeige. Ungekürzt sind es immer volle Zwanziger. */
  raw(points) { return Math.round(points * (1 + this.patience * .1) / 20) * 20; }
  get stars() { return this.won ? 1 + this.goal.stars.filter(least => this.score >= least).length : 0; }

  /** Gewonnen: Aus übrigen Zügen werden Sprengsätze, dann fliegt alles in die Luft, was noch zünden kann. */
  dessert() {
    const steps = [];
    for (let round = 0; round < 8; round++) {
      const made = this.plain().slice(0, Math.min(this.moves, Math.max(5, Math.ceil(this.moves / (8 - round)))));   // nach dem achten Gang ist nichts mehr übrig
      for (const at of made) this.cells[at].power = this.pick(["row", "col", "bomb"]);
      this.moves -= made.length;
      if (made.length) {
        steps.push({ what: "made", from: -1, made: made.map(at => ({ at, power: this.cells[at].power })), spent: made.length, points: this.earn(made.length * 200) });
      }
      const ready = [...this.cells.keys()].filter(at => this.cells[at].power);
      if (!ready.length) break;
      steps.push(this.clear(ready, 2), this.fall());
      this.settle(steps);
    }
    return steps;
  }
}
