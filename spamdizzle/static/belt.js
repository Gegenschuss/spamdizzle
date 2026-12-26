// Fleischbeschau, die Regeln: Mails, Dienstanweisungen, Akkord, Beschwerden. Ohne Bild und Ton, dieselbe Saat bringt dieselbe Schicht.
// Das Tempo bestimmt, wer spielt: Die nächste Mail kommt gleich nach der Entscheidung. Wie viele es sind, steht vorher fest, übrige Sekunden zählen.

import { dice } from "./match.js";

export const LAST = 36, EAT = "eat", PASS = "pass", HOLD = "hold", LETTERS = 3;   // LETTERS: so viele Beschwerden steckt die Dienststelle weg, ab Level 25 eine weniger, und die nächste ist eine zu viel
export const STEPS = [4, 8, 13, 19], CHARGE = 7, QUEUE = 5;   // ab so vielen Richtigen in Folge zählt alles doppelt, dreifach …; so viele laden den Zauber; so viele Mails liegen auf dem Band
export const GAP = [.2, .18, .16, .14, .12], OOPS = .42, NEWS = 1.5, SICK = 2.5, GOLD = 5, NUGGETS = 3, SEATS = 2, BREAK = 4, SPURT = 5, RISE = 5;   // Weg der nächsten Mail, Schreck nach einem Fehler, Stillstand bei einer Eilmeldung, was Bauchweh kostet, was echter Spam bringt und wie oft, freie Plätze in der Ablage, was eine Kaffeepause bringt
const RETURNS = 2, BACK = 4;   // Rückläufer: Was falsch lag, kommt nach so vielen Mails noch einmal, so oft je Schicht. Liegt es dann richtig, ist der Fehler vergeben.
const POINT = 50, REST = 60, BRISK = 2.4, EARLY = .4, HEAL = 3;   // BRISK: Wer schneller ist, bekommt mehr. EARLY: So wenig darf vom Modem erst da sein, dann trifft es doppelt

/** Ohne Anweisung zählt das Motiv: Das hier ist Spam, alles andere kommt durch */
export const SPAM = ["pill", "crown", "chip", "fish", "parcel", "rocket", "headset", "cactus", "phone", "offer", "pump", "tin", "chain"];
/** Von wem ein Motiv kommt, wenn nichts dabeisteht */
export const HOUSE = { pill: "doc", crown: "prince", chip: "jack", fish: "angela", parcel: "customs", rocket: "miner", headset: "support", cactus: "bella", phone: "grandson", offer: "shop", pump: "paul", cake: "elfriede", cat: "norbert", sock: "oma", tin: "cook", chain: "elfriede" };
/** Wer im Adressbuch steht, vorher und nach dem Umblättern */
export const BOOKS = { book: ["prince", "jack", "doc"], book2: ["angela", "customs", "bella"] };

const motif = (way, name) => [way, one => one.motif === name, "motif"], tail = (way, name) => [way, one => one.tail === name, "tail"];
/** Die Dienstanweisungen: wohin, für welche Mails, und an welchem Feld man es sieht. Streiten sich zwei, gilt die mit der höheren Nummer. */
export const NOTES = {
  pills: motif(PASS, "pill"), rise: motif(PASS, "rocket"), fall: motif(EAT, "rocket"), cacti: motif(PASS, "cactus"), chips: motif(PASS, "chip"), cats: motif(EAT, "cat"), crowns: motif(PASS, "crown"), pumps: motif(PASS, "pump"),
  offers: motif(PASS, "offer"), tins: motif(PASS, "tin"), fishes: motif(PASS, "fish"), cakes: motif(EAT, "cake"), chains: motif(HOLD, "chain"),
  urgent: tail(EAT, "clock"), hearts: tail(EAT, "heart"), gears: tail(EAT, "gear"), trojans: tail(EAT, "trojan"), cracks: tail(EAT, "crack"), crowd: tail(EAT, "crowd"),
  seals: [PASS, one => one.motif === "pill" && one.tail === "seal", "tail"], links: [EAT, one => one.tail === "to" && one.link !== one.motif, "tail"],
  postage: [PASS, one => one.motif === "parcel" && one.mark, "mark"], grandson: [PASS, one => one.from === "grandson" && one.mark, "mark"], uncles: [PASS, one => one.from === "uncle" && one.mark, "mark"], fakes: [EAT, one => one.fake, "mark"],
  norbert: [PASS, one => one.from === "norbert" && !one.fake, "from"], masks: [EAT, one => one.wear === "beard", "from"], hats: [EAT, one => one.wear === "hat", "from"], chief: [HOLD, one => one.from === "chief", "from"], vikings: [PASS, one => one.from === "viking", "from"],
  book: [PASS, one => BOOKS.book.includes(one.from), "from"], book2: [PASS, one => BOOKS.book2.includes(one.from), "from"], copies: [EAT, one => one.copy, "motif"],
  void: ["", () => false, ""],   // „Zettel 1 gilt nicht“, siehe judge()
};
/** Wohin eine Mail gehört -> [wohin, an welchem Feld man es sieht, welche Anweisung]. Die echte Oma darf immer durch. */
export function judge(mail, notes) {
  if (mail.gold) return [EAT, "motif", "gold"];
  if (mail.from === "oma" && !mail.fake && !mail.wear && !mail.copy) return [PASS, "from", "oma"];
  const name = notes.slice(Number(notes.includes("void"))).findLast(one => one && NOTES[one][1](mail));
  return name ? [NOTES[name][0], NOTES[name][2], name] : [SPAM.includes(mail.motif) ? EAT : PASS, "motif", ""];
}

/** Die Level: Name, Sekunden, wie viele Mails, davon Spam, Anweisungen, was vorkommt.
 * Eine Mail schreibt sich motif@absender!#marke~anhängsel*. Ohne @ kommt sie vom üblichen Absender, ! trägt einen falschen Bart, ^ einen Doktorhut, * ist eine blasse Kopie,
 * #own ist die eigene Marke, eine fremde verrät eine Fälschung, ~to_fish ist ein Wegweiser zum Fisch, ~to einer zum eigenen Motiv.
 * plain: hier sagt schon das Motiv die Wahrheit, lure: hier nicht. lie: so viele davon liegen auf dem Band. first: so fängt es an. holds: [wie viele, welche] gehören in die Ablage.
 * news: [vor welcher Mail, welcher Zettel, was dann daraufsteht], Zettel -1 ist eine Durchsage. flood: [ab welcher Mail, wie viele] kommen im Dutzend, double: So viele letzte Mails zählen doppelt.
 * after: [ab welcher Mail, was dann öfter kommt], look: was man schlecht sieht (lamp, wind, flicker, fade, stamps) */
const LEVELS = [
  ["box", 36, 14, 8, [], "pill crown chip cake cat", "", 0, { first: ["pill", "crown", "cake", "chip"] }],
  ["customs", 42, 18, 10, [], "parcel parcel pill crown cake cat", "chip@oma offer@oma sock pill@oma", 4, { first: ["parcel", "sock", "cake", "crown", "chip@oma"] }],
  ["boss", 46, 20, 10, ["pills"], "crown parcel chip cake cat sock", "pill", 7, { first: ["crown", "pill", "cat", "parcel", "pill"] }],
  ["sale", 50, 24, 13, ["postage"], "parcel parcel offer cake cat sock", "parcel#own parcel#own offer@oma", 7, { first: ["parcel", "parcel#own", "cake"], flood: [[8, 7, "offer"], [18, 5, "parcel"]] }],
  ["support", 50, 24, 13, ["norbert"], "headset headset pill chip cake sock", "headset@norbert pill@norbert crown@norbert chip@norbert", 7, { first: ["headset", "cat", "pill@norbert", "cake"], flood: [[9, 6, "headset"]] }],
  ["today", 56, 24, 13, ["urgent"], "offer phone chip cake cat sock", "cake~clock cat~clock cake~clock offer@oma sock~clock", 9, { first: ["cat", "cat~clock", "offer", "sock~clock"], double: 8 }],
  ["mine", 56, 26, 13, ["rise"], "chip crown cake cat sock", "rocket rocket chip@oma", 9, { spell: "SEARCH", first: ["rocket", "chip", "cat"], news: [[17, 0, "fall"]], after: [[17, "rocket"]] }],
  ["singles", 60, 26, 13, ["cacti", "hearts"], "phone crown cake cat sock", "cactus cactus cake~heart cat~heart sock~heart", 10, { spell: "SEARCH", first: ["cactus", "cake~heart", "cat", "sock~heart"], flood: [[15, 5, "cactus~heart"]] }],
  ["wheel", 68, 27, 13, ["chips", "gears"], "offer pill cake~clip cat~clip cake sock", "chip chip cake~gear cat~gear chip~gear", 11, { spell: "SEARCH", first: ["cat~clip", "cat~gear", "chip", "offer"] }],
  ["grandson", 68, 28, 14, ["grandson", "cats"], "phone phone fish crown cake sock", "phone#own phone#own cat cat fish@oma", 11, { spell: "SEARCH", first: ["phone", "phone#own", "cat", "cake"] }],
  ["jackpot", 68, 28, 14, ["chips", "fakes"], "pill#own fish#own crown#own cake#own cat#own", "chip#own chip#own cake#angela cat#jack sock@oma#grandson cake#prince", 11, { spell: "SEARCH", first: ["cake#own", "cake#angela", "chip#own", "crown#own"] }],
  ["modem", 90, 30, 0, ["postage", "fakes"], "parcel headset#own chip#own cake#own cat#own", "parcel#own cake#support cat#jack chip@oma#own sock@oma#grandson", 0, { spell: "SEARCH", boss: true, load: 1.5, redial: 8, first: ["headset#own", "cake#own", "parcel#own"] }],
  // Kurpark
  ["before", 84, 36, 21, ["crowns", "masks"], "offer pill cake cat sock", "crown! cake! cat! sock! crown crown", 12, { spell: "SEARCH", first: ["cake", "cake!", "crown", "pill", "sock!"] }],
  ["pump", 85, 36, 21, ["pumps", "links"], "fish~to pill chip~to cake~to cat~to sock", "pump~to pump cake~to_fish cat~to_pill pump~to_crown", 12, { spell: "SEARCH", first: ["cake~to", "cake~to_fish", "pump~to", "chip~to"] }],
  ["copies", 85, 36, 20, ["chips", "cracks"], "offer crown~seal cake~seal cat~seal sock", "chip chip~seal cake~crack cat~crack chip~crack", 12, { spell: "SEARCH", first: ["cat~seal", "cat~crack", "chip~seal", "offer"], flood: [[14, 6, "offer"]] }],
  ["pharmacy", 80, 34, 19, ["seals", "masks"], "pill pill~crack fish cake cat sock", "pill~seal pill~seal cake! cat! pill!~seal", 12, { spell: "SEARCH", first: ["pill", "pill~seal", "cat!", "pill~crack"], news: [[19, 0, "pills"]], after: [[19, "pill"]] }],
  ["outlet", 84, 36, 20, ["postage", "hearts"], "offer parcel crown cake cat sock", "parcel#own parcel#own cake~heart cat~heart offer@oma", 13, { spell: "EXPUNGE", first: ["parcel", "parcel#own", "cat~heart", "offer"], flood: [[7, 7, "offer"], [21, 8, "parcel"]] }],
  ["exit", 80, 34, 18, ["cacti", "links"], "fish~to offer~to cake~to cat~to sock", "cactus~to cactus cake~to_pill cat~to_fish cactus~to_fish", 12, { spell: "EXPUNGE", first: ["cat~to", "cactus", "cake~to_pill"], news: [[9, -1, "flip"], [22, -1, "flip"]] }],
  ["bank", 68, 37, 19, ["fakes", "chief"], "fish#own chip#own pill#own cake#own cat#own", "cake#angela cat#angela sock@oma#angela cake#doc chip@oma#own", 11, { spell: "EXPUNGE", holds: [5, "offer@chief parcel@chief cake@chief"], first: ["fish#own", "offer@chief", "cake#angela", "cat#own"] }],
  ["palace", 74, 38, 21, ["crowns", "gears", "chief"], "pill parcel~clip cake~clip cat~clip sock", "crown crown~clip cake~gear cat~gear crown~gear", 12, { spell: "EXPUNGE", holds: [4, "offer@chief crown@chief cat@chief"], first: ["crown", "crown~gear", "crown@chief", "cake~clip"], flood: [[12, 6, "crown"]] }],
  ["clinic", 60, 33, 18, ["pills", "trojans"], "headset~clip fish cake~clip cat~clip sock", "pill pill~clip cake~trojan cat~trojan pill~trojan", 13, { spell: "EXPUNGE", first: ["cat~clip", "cat~trojan", "pill~clip", "headset~clip"], news: [[20, 2, "cats"]], after: [[20, "cat"]] }],
  ["fax", 76, 36, 21, ["chips", "copies"], "parcel offer cake cat sock", "chip chip cake* cat* chip* sock*", 14, { spell: "IDLE", first: ["cake", "cake*", "chip", "chip*"] }],
  // 1978: ab hier kommt die Post auf Papier
  ["book", 74, 36, 21, ["book", "hearts"], "parcel fish pump cake cat sock", "crown chip pill cake~heart cat~heart crown~heart cactus", 13, { spell: "IDLE", first: ["crown", "parcel", "cat~heart", "chip"], news: [[18, 0, "book2"]], after: [[18, "fish"]] }],
  ["giant", 100, 26, 0, ["postage", "cracks"], "parcel crown~seal chip cake~seal cat sock", "parcel#own cake~crack cat~crack crown~crack cake* cat* chip*", 0, { spell: "IDLE", boss: true, first: ["parcel", "parcel#own", "cat~crack"], news: [[8, 0, "crowns"], [16, 1, "copies"], [24, 0, "chips"], [32, 1, "cracks"]] }],
  ["first", 70, 36, 21, ["crowns", "crowd"], "pill offer~few cake~few cat~few sock", "crown crown~few cake~crowd cat~crowd crown~crowd", 14, { spell: "SEARCH", first: ["cake~few", "cake~crowd", "crown~few", "pill"] }],
  ["uncles", 66, 36, 21, ["uncles", "fakes"], "crown@uncle chip@uncle pill#own cake#own cat#own", "crown@uncle#own chip@uncle#own cake#uncle cat#jack sock@oma#uncle", 14, { spell: "EXPUNGE", look: "stamps", first: ["crown@uncle", "crown@uncle#own", "cake#uncle", "cat#own"] }],
  ["copier", 84, 37, 19, ["norbert", "copies", "chains"], "pill offer cake cat sock", "pill@norbert chip@norbert cake* cat* offer@norbert*", 12, { spell: "IDLE", holds: [5, "chain chain@norbert chain@bella"], first: ["chain", "pill@norbert", "cake*", "cat"] }],
  ["ring", 80, 36, 21, ["cacti", "cracks"], "fish offer cake~seal cat~seal sock", "cactus cactus~seal cake~crack cat~crack cactus~crack", 13, { spell: "SEARCH", look: "lamp", first: ["cat~seal", "cactus", "cake~crack"], news: [[20, 0, "offers"]], after: [[20, "offer"]] }],
  ["pyramid", 62, 34, 19, ["crowns", "crowd"], "pill chip~few cake~few cat~few sock", "crown crown~few cake~crowd cat~crowd crown~crowd", 13, { spell: "EXPUNGE", first: ["crown", "cat~crowd", "cake~few"], news: [[14, 2, "void"], [25, 0, "chips"], [25, 2, null]], after: [[14, "crown"], [25, "chip"]] }],
  // Das Café von 1970
  ["cafe", 56, 34, 19, ["tins", "hearts"], "fish chip tin cake cat sock", "tin tin cake~heart cat~heart fish chip", 13, { spell: "IDLE", first: ["tin", "fish", "cake~heart"], news: [[12, 0, "fishes"], [23, 0, "chips"]], after: [[12, "fish"], [23, "chip"]] }],
  ["toll", 68, 36, 21, ["postage", "masks", "crowd"], "parcel offer cake~few cat~few sock", "parcel#own parcel#own cake! cat! cake~crowd parcel#own~crowd", 14, { spell: "EXPUNGE", first: ["parcel", "parcel#own", "cat!", "cake~crowd"], news: [[14, -1, "audit"]] }],
  ["tree", 80, 38, 21, ["crowns", "cracks", "chains"], "pill offer~seal cake~seal cat~seal sock", "crown crown~seal cake~crack cat~crack crown~crack", 12, { spell: "SEARCH", look: "wind", holds: [6, "chain chain@prince chain@norbert"], first: ["chain", "crown", "cat~crack"] }],
  ["bus", 52, 34, 19, ["offers", "cakes"], "pill fish chip cat sock cat", "offer offer cake cake cake@norbert", 15, { spell: "EXPUNGE", first: ["offer", "cake", "cat", "pill"], news: [[14, -1, "coffee"]], flood: [[15, 9, "offer"]] }],
  ["doctor", 58, 35, 18, ["pills", "hats", "chief"], "crown parcel cake cat sock", "pill pill cake^ cat^ pill^ sock^", 13, { spell: "IDLE", look: "flicker", holds: [4, "pill@chief cake@chief offer@chief"], first: ["pill", "cat^", "pill@chief", "cake"] }],
  ["ink", 77, 36, 21, ["cacti", "fakes", "copies"], "pill#own fish#own cake#own cat#own", "cactus#own cactus#own cake#angela cat#jack cake#own* cat#own*", 14, { spell: "SEARCH", look: "fade", first: ["cake#own", "cactus#own", "cake#own*", "cat#jack"] }],
  ["vikings", 110, 36, 0, ["vikings", "masks"], "tin tin cake cat sock fish", "tin@viking tin@viking cake@viking! cat! cake! sock!", 0, { spell: "SEARCH", boss: true, choir: 9, first: ["tin", "tin@viking", "cat!"], news: [[10, 0, "tins"], [20, 1, "crowd"], [30, 0, "vikings"]] }],
];
/** Der Chor lässt Zettel 2 fallen, dann zählen Empfänger statt Bärte: Solche Post braucht es dafür */
const LATE = { crowd: ["cake~crowd", "cat~crowd", "tin@viking~crowd", "cat~few"] };

/** Die Reihenfolge im Endlosmodus, jeden Tag eine andere: die ersten drei Runden aus den Leveln 7 bis 18, danach kommt jedes einmal dran, bevor sich eins wiederholt, und jede fünfte Runde ist ein Endgegner */
const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5), BIG = [12, 24, 36], SMALL = LEVELS.map((_, i) => i + 1).filter(k => k > 6 && !BIG.includes(k));
export function roster(round, day = today()) {
  if (round % 5 === 0) return BIG[(round / 5 - 1) % 3];
  const mix = (list, seed) => { const random = dice(seed), all = [...list]; for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; } return all; };
  const n = round - Math.floor(round / 5) - 1, turn = Math.floor(n / SMALL.length), pot = mix(SMALL, day * 131 + turn * 17 + 5), easy = pot.filter(k => k < 19).slice(0, 3);
  return (turn ? pot : [...easy, ...pot.filter(k => !easy.includes(k))])[n % SMALL.length];
}
/** Der Plan für Level k, nach dem letzten geht es endlos weiter. at: welches Level das eigentlich ist. goal: So viel Spam muss weg, damit es reicht. gut: Dieters Bauch redet mit. seats: So viele freie Plätze hat die Ablage */
export function plan(k, day) {
  const round = Math.max(0, k - LAST), at = round ? roster(round, day) : k, one = LEVELS[at - 1];
  const [name, time, many, spam, notes, plain, lure, lies, more] = one, extra = Math.min(6, round >> 1), split = text => text ? text.split(" ") : [];
  const own = { spell: "", boss: false, double: at > 6 && !more.boss ? SPURT : 0, look: "", first: [], news: [], flood: [], after: [], choir: 0, ...more }, list = own.boss ? 0 : spam + extra, [holds, held] = own.holds || [0, ""];
  return { ...own, k, at, name, round, time: Math.round(time * (round ? (own.boss ? 1.16 : 1.07) * .965 ** round : 1)), many: many + extra, spam: list, goal: own.boss ? many : list - (k < 7 ? 3 : 2), notes, plain: split(plain), lure: split(lure), lies, holds, held: split(held), gut: k > 9, seats: at > 18 ? SEATS : 0, letters: at > 24 || round > 9 ? LETTERS - 1 : LETTERS, old: at > 22 };
}
/** Aus der Kurzschrift wird eine Mail */
export function read(text) {
  const [, motif, from = HOUSE[motif], wear, sign, tail = "", link = motif, copy] = /^([a-z]+)(?:@([a-z]+))?([!^])?(?:#([a-z]+))?(?:~([a-z]+)(?:_([a-z]+))?)?(\*)?$/.exec(text), mark = sign === "own" || !sign && from === "oma" ? from : sign || "";
  return { motif, from, wear: { "!": "beard", "^": "hat" }[wear] || "", mark, tail, link, copy: Boolean(copy), fake: Boolean(mark) && mark !== from };
}

export class Shift {
  /** help: 0 bis 4, nach Niederlagen geht es gemächlicher zu. extra: Sekunden mehr. sides: wie oft welche Beilage auf dem Teller liegt, siehe canteen.js. change: zum Eichen und für die Tests */
  constructor(k, { seed = 1, help = 0, extra = 0, sides = {}, change = {} } = {}) {
    const p = this.plan = { ...plan(k), ...change }, { nap = 0, polite = 0, tea = 0, flask = 0 } = sides;
    p.time += nap * 6; p.letters += polite; if (tea) p.lies = Math.max(3, p.lies - tea * 3);
    Object.assign(this, { k, help, random: dice(seed), time: p.time * (1 + help * .12) + extra, state: "ready", events: [], notes: [...p.notes], ids: 0, clock: 0 });
    Object.assign(this, { streak: 0, best: 0, shaky: false, seats: p.seats, still: 0, audit: 0, flipped: false, score: 0, right: 0, eaten: 0, omas: 0, rushed: false, missed: 0, complaints: 0, letters: p.letters + (help > 1 ? 1 : 0), spare: (k < 7 ? 3 : 2) + (help > 2 ? 1 : 0), why: {}, hp: p.boss ? p.goal -= help : 0 });
    Object.assign(this, { wait: 0, span: .2, pause: 0, deaf: 0, age: 0, idle: 0, charge: 0, beam: 0, waiting: null, bulletin: null, next: null, met: new Set(), nuggets: 0, returns: 0, row: 0, sweep: 0, lines: {} });
    if (flask) this.charge = CHARGE;
    this.whole = this.time;
    this.deck = p.boss ? [] : this.shuffle();
    this.belt = [];
    this.fill();
  }
  tell(kind, more = {}) { this.events.push({ ...more, kind }); }

  // --- Mails ---

  /** Was vor der n-ten Mail an den Zetteln steht */
  valid(n) { const notes = [...this.plan.notes]; for (const [at, slot, note] of this.plan.news) if (at <= n && slot >= 0) { if (note) notes[slot] = note; else notes.splice(slot, 1); } return notes; }
  any(list) { return list[Math.floor(this.random() * list.length)]; }
  make(text, n) {
    const mail = { id: this.ids++, n: Math.floor(this.random() * 1e6), text, torn: false, rush: false, gold: false, scan: this.any([1, 1, -1]), ...read(text) };
    if (this.plan.look === "stamps") mail.hint = this.any([EAT, PASS]);   // der Praktikant hat schon mal vorgestempelt, geraten
    [mail.way, mail.field, mail.note] = judge(mail, this.valid(n));
    mail.lie = mail.way !== HOLD && mail.way !== (SPAM.includes(mail.motif) ? EAT : PASS);
    return mail;
  }
  /** Der ganze Stapel: genau so viel Spam und so viele Finten wie geplant, höchstens dreimal hintereinander dieselbe Richtung und nie dreimal dasselbe Bild */
  shuffle() {
    const { many, spam, lies, first, flood, plain, lure, after, holds, held } = this.plan;
    for (let go = 0; ; go++) {
      const deck = [];
      this.ids = 0;
      let eats = 0, tricks = 0, laid = 0;
      for (let n = 0; n < many; n++) {
        const left = many - n, wave = flood.find(([from, long]) => n >= from && n < from + long), [a, b] = deck.slice(-2), run = deck.length > 2 && deck.slice(-3).every(one => one.way === b.way);
        const aside = !first[n] && !wave && b?.way !== HOLD && this.random() < (holds - laid) / Math.max(1, left - 2) * 1.3, way = aside ? HOLD : run ? b.way === EAT ? PASS : EAT : this.random() < (spam - eats) / (left - (holds - laid)) ? EAT : PASS, lie = lure.length > 0 && this.random() < (lies - tricks) / left;
        const late = after.findLast(([at]) => n >= at)?.[1];   // was der neue Zettel betrifft, soll danach auch kommen
        let mail = null;
        if (first[n]) mail = this.make(first[n], n);
        else if (aside) mail = this.make(this.any(held), n);
        else if (wave && (n === wave[0] || this.random() < .74)) mail = this.make(wave[2], n);   // im Dutzend billiger, aber nicht jede ist gleich
        else for (let i = 0; i < 40; i++) {
          const text = this.any(i > 30 ? [...plain, ...lure] : lie ? lure : plain);
          if (a && a.text === text && b.text === text) continue;
          this.ids = n;
          mail = this.make(late && this.random() < .3 ? late : text, n);
          if (mail.way === way && mail.lie === lie || i > 20 && mail.way === way) break;
        }
        if (wave) mail.rush = true;
        eats += mail.way === EAT; tricks += mail.lie; laid += mail.way === HOLD;
        deck.push(mail);
      }
      if (eats === spam && laid === holds && tricks >= lies - 1 || go > 900) return this.tear(deck.map(mail => this.line(mail)));
    }
  }
  /** Die Betreffe eines Motivs kommen reihum, damit keiner gleich noch einmal dran ist */
  line(mail) { const { motif } = mail; mail.line = this.lines[motif] = (this.lines[motif] ?? mail.n) + 1; return mail; }
  /** Ein paar Spammails fehlt eine Ecke. Dazu sagt der Bauch nichts. */
  tear(deck) { if (this.plan.gut) for (const n of [6, 17]) { const mail = deck.slice(n).find(one => one.way === EAT && !one.lie); if (mail) mail.torn = true; } return deck; }
  /** Legt nach. Beim Endgegner geht der Stapel nie zu Ende */
  fill() {
    const { plain, lure, first, boss } = this.plan;
    if (!boss) this.belt.push(...this.deck.splice(0, QUEUE - this.belt.length));
    else while (this.belt.length < QUEUE) {
      const n = this.ids, old = this.last, way = old && old.run > 2 ? old.way === EAT ? PASS : EAT : this.random() < .56 ? EAT : PASS;
      let mail;
      for (let i = 0; i < 40; i++) { this.ids = n; mail = this.make(first[n] || this.any(this.random() < .5 ? plain : [...lure, ...LATE[this.valid(n).at(-1)] || []]), n); if (first[n] || mail.way === way && mail.text !== old?.text) break; }
      mail.run = old?.way === mail.way ? old.run + 1 : 1;
      mail.torn = n % 13 === 9 && mail.way === EAT && !mail.lie;
      this.belt.push(this.last = this.line(mail));
    }
  }
  get front() { return this.belt[0]; }
  /** Wie viele Mails noch kommen */
  get open() { return this.belt.length + this.deck.length; }
  /** Das Bauchgefühl: 0 Post, 1 unentschieden, 2 Spam, null: stumm. Es kennt nur Motive. Anweisungen kann es nicht lesen, und bei Fremden rät es. */
  feel(mail) {
    if (mail.torn) return null;
    if (mail.gold) return 2;
    const spam = SPAM.includes(mail.motif), luck = mail.n % 100;
    if (!this.met.has(mail.from) && this.help < 3) return luck < 40 ? 0 : luck < 60 ? 1 : 2;
    return luck < 12 ? 1 : spam ? 2 : 0;
  }

  // --- Entscheiden ---

  begin() { if (this.state === "ready") { this.state = "play"; this.wait = this.span = .5; } }
  get gain() { return 1 + STEPS.filter(step => this.streak >= step).length; }
  get heat() { return Math.min(1, this.streak / STEPS.at(-1)); }
  /** Wie viel vom Endgegner-Modem schon da ist, 0 bis 1 */
  get loaded() { return this.plan.load ? Math.min(1, this.age / this.plan.load) : 1; }
  get ready() { return Boolean(this.plan.spell) && this.charge >= CHARGE; }
  get left() { return this.plan.boss ? Math.max(0, this.hp) : Math.max(0, this.plan.goal - this.eaten); }
  /** Zählt gerade alles doppelt? Am Schluss des Schlussverkaufs und solange der Betriebsprüfer zusieht */
  get twice() { return this.audit > 0 || Boolean(this.plan.double) && this.open <= this.plan.double; }
  /** Eilmeldung gelesen: Weiter geht es gleich und nicht erst nach der ganzen Pause. Die Uhr steht so lange, geschenkt gibt es also nichts. */
  skip() { this.pause = Math.min(this.pause, .15); }
  /** Fressen, durchlassen oder zur Seite legen. Wer schneller ist als das Band, dessen Entscheidung gilt für die nächste Mail. */
  decide(to) {
    const { front } = this;
    if (this.state !== "play" || this.waiting || this.pause > 0 || this.bulletin || this.deaf > 0 || !front || to === HOLD && !this.plan.seats) return false;
    if (this.wait > 0) { this.next = to; return true; }
    if (front.way === to) this.good(front, to);
    else if (to !== HOLD) this.bad(front, to);
    else if (this.seats > 0) this.park(front);
    else { this.tell("full"); return false; }
    return true;
  }
  good(mail, to) {
    const before = this.gain, quick = Math.max(0, 1 - this.age / BRISK), early = Boolean(this.plan.load) && this.loaded < EARLY, times = this.twice ? 2 : 1;
    this.streak++; this.shaky = false;
    this.best = Math.max(this.best, this.streak);
    this.charge = Math.min(CHARGE, this.charge + 1);
    const points = Math.round(POINT * this.gain * times * (1 + quick) / 10) * 10;
    if (mail.gold) this.eaten += Number(!this.plan.boss);
    this.settle(mail, to, points, early ? 2 : 1);
    this.tell("right", { mail, to, points, streak: this.streak, quick, early, times });
    this.pardon(mail);
    if (this.gain > before) this.tell("gain", { gain: this.gain });
    if (this.plan.spell && this.charge === CHARGE && !this.told) { this.told = true; this.tell("ready"); }
    this.roll();
  }
  /** Eine Retour, beim zweiten Mal richtig: Der Fehler ist vergeben, und was er vom Akkord gekostet hat, kommt zurück */
  pardon(mail) { if (!mail.back) return; this[mail.back]--; this.streak += mail.lost; this.best = Math.max(this.best, this.streak); this.tell("mercy", { lost: mail.lost }); }
  /** Eine Mail ist richtig gelandet */
  settle(mail, to, points, hits = 1) { if (mail.note === "oma") this.omas++; this.right++; this.met.add(mail.from); this.score += points; if (to === EAT) this.eaten++; if (this.plan.boss) this.hp -= hits; }
  /** Zwei Plätze sind frei für Post, bei der man nicht sicher ist. Sie zählt dann gar nicht, weder so noch so. */
  park(mail) {
    this.seats--; this.met.add(mail.from);
    if (mail.way === EAT && !this.plan.boss) this.plan.goal--;
    this.tell("park", { mail, to: HOLD });
    this.roll();
  }
  /** Der erste Fehler halbiert den Akkord, erst der zweite hintereinander löscht ihn */
  bad(mail, to) {
    const key = mail.note || (mail.way === EAT ? "spam" : "post");
    this.why[key] = (this.why[key] || 0) + 1;
    const { streak } = this;
    this.streak = this.shaky ? 0 : streak >> 1; this.shaky = true; this.next = null;
    this.met.add(mail.from);
    if (to === PASS && mail.way === EAT) { this.missed++; this.time -= SICK; } else this.complaints++;
    if (this.plan.boss) { this.complaints = this.complaints + this.missed; this.missed = 0; }   // Endgegner merken sich alles
    if (this.plan.boss) this.hp = Math.min(this.plan.goal, this.hp + HEAL);
    else if (this.k > 3 && !mail.back && this.returns < RETURNS) this.send(mail, mail.way === EAT ? "missed" : "complaints", streak - this.streak);
    this.tell("wrong", { mail, to, field: mail.field, over: this.complaints > this.letters || !this.plan.boss && this.missed > this.spare });
    this.roll();
    this.wait = this.span = OOPS; this.deaf = OOPS * .6;   // ein Wisch im Schreck zählt nicht
  }
  /** Der Rückläufer reiht sich weiter hinten wieder ein. Es gilt, was dort an den Zetteln steht. */
  send(mail, back, lost) {
    this.returns++;
    const at = Math.min(this.belt.length, BACK), one = { ...mail, id: -9 - this.returns, back, lost, torn: false, rush: false };
    [one.way, one.field, one.note] = judge(one, this.valid(Math.max(...this.belt.slice(0, at).map(({ id }) => id))));
    this.belt.splice(at, 0, one);
  }
  /** Das Band rückt nach */
  roll() {
    this.belt.shift();
    this.fill();
    this.wait = this.span = this.front?.rush ? .1 : GAP[this.gain - 1]; this.age = 0; this.row++;
    if (this.open === this.plan.double && !this.rushed) { this.rushed = true; this.tell("spurt"); }   // eine Retour kann danach noch einmal über die Grenze führen
    if (this.plan.choir && this.row % this.plan.choir === 0) this.tell("choir");
    if (this.front?.back) this.tell("back");
    if (this.beam > 0) this.beam--;
    if (this.audit > 0) this.audit--;
    if (this.front) this.bulletin = this.plan.news.find(([at, , note]) => note && at === this.front.id) || null;
  }
  /** Echter Spam aus dem Postfach: eine goldene Mail, höchstens dreimal je Schicht. Gezeigt wird nie, was darin stand. */
  feed(n = 1) {
    const many = Math.min(n, NUGGETS - this.nuggets);
    if (many <= 0 || !["ready", "play"].includes(this.state)) return 0;
    const { ids } = this;
    this.nuggets += many;
    this.time += GOLD * many;   // gleich, denn so wird es auch angesagt
    for (let i = 0; i < many; i++) this.belt.splice(Math.min(this.belt.length, 2 + i), 0, { ...this.make("pill", 0), id: -this.nuggets - i, motif: "gold", from: "filter", mark: "", gold: true, way: EAT, field: "motif", note: "gold", lie: false });
    this.ids = ids;
    return many;
  }

  // --- Zauber und Endgegner ---

  cast() { if (!this.ready || this.waiting || this.state !== "play") return false; this.waiting = "spell"; this.next = null; return true; }
  /** SEARCH umkringelt, worauf es ankommt. EXPUNGE räumt die nächsten Mails richtig weg und macht nach einer Eilmeldung weiter. IDLE hält die Uhr an. */
  release(strength = 0) {
    const { spell } = this.plan;
    this.waiting = null; this.charge = 0; this.told = false;
    if (spell === "SEARCH") this.beam = 4 + strength * 2;
    if (spell === "IDLE") this.still = 6 + strength * 3;
    this.tell("cast", { spell, strength, swept: spell === "EXPUNGE" ? this.clear(3 + strength) : [] });
  }
  clear(many) {
    const swept = [];
    for (this.sweep = many; this.sweep && this.front && !this.bulletin; this.sweep--) { const mail = this.front; this.settle(mail, mail.way, POINT * this.gain); this.pardon(mail); swept.push(mail); this.roll(); }
    if (!this.front) this.sweep = 0;
    return swept;
  }
  /** Nach dem letzten Schlag: Bei 0 steht der Endgegner noch einmal auf, und es bleibt Zeit, ihn zu erwischen. Beim zweiten Mal bleibt er liegen */
  finish(strength) { this.waiting = null; if (strength > 0 || this.risen) this.end("won"); else { this.risen = true; this.hp = 2; this.time = Math.max(this.time, RISE); this.tell("up"); } }
  /** Nachschlag nach einer Niederlage: Sekunden, und eine Beschwerde wandert in den Schredder */
  more(seconds) {
    if (this.state !== "lost") return false;   // auch wenn das Band schon leer ist: Dann war es die letzte Mail, und die Schicht ist damit geschafft
    this.time = Math.max(0, this.time) + seconds;
    this.complaints = Math.min(this.complaints, this.letters); this.missed = Math.min(this.missed, this.spare);
    Object.assign(this, { state: "play", wait: .4, span: .4 });
    return true;
  }
  /** Durchsagen: die Seiten tauschen, Kaffeepause, Betriebsprüfung */
  announce(name) { if (name === "flip") this.flipped = !this.flipped; if (name === "coffee") this.time += BREAK; if (name === "audit") this.audit = 9; }
  end(state, by) { this.state = state; this.tell(state, { by }); }

  // --- Zeit ---

  step(dt) {
    if (this.state === "play" && !this.waiting) this.tick(dt);
    return this.events.splice(0);
  }
  tick(dt) {
    const { boss } = this.plan;
    this.clock += dt;
    if (boss && this.hp <= 0) { this.waiting = "finale"; return this.tell("down"); }
    if (this.complaints > this.letters) return this.end("lost", "letters");
    if (!boss && this.missed > this.spare) return this.end("lost", "spam");
    if (!this.front) return this.end("won");
    if (this.pause > 0 && (this.pause -= dt) > 0) return;
    if (this.sweep && !this.bulletin) { this.tell("cast", { spell: "EXPUNGE", strength: 0, swept: this.clear(this.sweep) }); return; }
    this.deaf -= dt;
    if (this.bulletin) {   // Eilmeldung: Der neue Zettel hängt, bevor die nächste Mail kommt
      const [, slot, note] = this.bulletin;
      Object.assign(this, { bulletin: null, next: null, notes: this.valid(this.front.id), pause: NEWS });
      if (slot < 0) this.announce(note);
      return this.tell("news", { slot, note });
    }
    if (this.still > 0) this.still -= dt; else this.time -= dt;
    if (this.time <= 0) { this.time = 0; return this.left && !boss || boss ? this.end("lost", "time") : this.end("won"); }
    if (this.wait > 0) {
      if ((this.wait -= dt) > 0) return;
      if (this.next) { const to = this.next; this.next = null; this.decide(to); return; }
    }
    this.age += dt;
    const { front, plan: { redial } } = this;
    if (redial && front.id % redial === 5 && !front.again && this.loaded > .5) { front.again = true; this.age = 0; this.tell("redial"); }   // Besetzt! Die Mail lädt noch einmal von vorn
  }
  /** Kam alles durch, was von Oma war? Dann schreibt sie zurück, siehe granny.js */
  get dear() { return this.omas > 0 && !this.why.oma; }
  /** Übrige Sekunden zählen mit */
  get rest() { return Math.round(Math.max(0, this.time)) * REST; }
}
/** Punktgrenzen für zwei und drei Sterne, geeicht mit den Bots aus test_belt.mjs: Ein starker holt in knapp der Hälfte seiner Siege den dritten */
const STARS = [4100, 5500, 5900, 7900, 7600, 10500, 11100, 10600, 11200, 11600, 11500, 11500, 15000, 15100, 15400, 14300, 11700, 10600, 11200, 11500, 9700, 15100, 14900, 12500, 14400, 10800, 15100, 13200, 10000, 13100, 11900, 14700, 10100, 11800, 13800, 15800];
/** Fürs Arbeitszeugnis: [wie sorgfältig, wie schnell]. 0 fehlerlos, 1 fast, 2 hat vor allem echte Post gefressen, 3 hat vor allem Spam durchgelassen. Tempo: 0 sehr, 1 ordentlich, 2 stets bemüht */
export function grade({ missed, complaints, best }) {
  const slips = missed + complaints;
  return [!slips ? 0 : slips < 3 ? 1 : complaints > missed ? 2 : 3, best >= STEPS[3] ? 0 : best >= STEPS[1] ? 1 : 2];
}
export function bars(k) { const one = plan(k), full = STARS[LEVELS.findIndex(([name]) => name === one.name)] * (one.round ? .9 : 1); return [Math.round(full * .62 / 100) * 100, Math.round(full / 100) * 100]; }
