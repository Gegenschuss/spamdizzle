// Der Spielstand im Browser. Geprüft wird er wie auf dem Server (play in web.py), denn er kann aus einer Datei kommen.

const TINS = ["dosenrausch", "dosenrausch2", "dosenrausch3"], LAST = "dosenrausch-dose";   // drei Spielstände, und welcher der letzte war
const MOST = { level: 999, moves: 99, counted: 1e9, spent: 1e15, day: 1e6, streak: 9999, seen: 999, wins: 999, pig: 99, wheel: 1e6, season: 1e5, meat: 9999 };
const SWITCHES = ["sound", "music", "plain", "gold"];
const whole = (n, most) => Number.isInteger(n) && n >= 0 && n <= most;
const few = some => Array.isArray(some) && some.length < 100 && some.every(n => whole(n, 99));
const few12 = some => Array.isArray(some) && some.length < 13 && some.every(n => whole(n, 1e9));
const row = most => some => Array.isArray(some) && some.length === most.length && some.every((n, i) => whole(n, most[i]));   // je Kapitel eine Zahl
/** Der Betrieb aus dem Finale: flach, aus Zahlen, Schaltern und kurzen Listen davon. Dasselbe prüft firm in mascot.py. */
const plain = n => typeof n === "boolean" || typeof n === "number" && n >= 0 && n <= 1e30;
const firm = one => one === null || typeof one === "object" && !Array.isArray(one) && Object.keys(one).length <= 40 && ["v", "sum"].every(key => typeof one[key] === "number") &&
  Object.entries(one).every(([key, n]) => /^[a-z]{1,12}$/.test(key) && (plain(n) || Array.isArray(n) && n.length <= 99 && n.every(plain)));
const RULES = {
  ...Object.fromEntries(Object.entries(MOST).map(([name, most]) => [name, n => whole(n, most)])), ...Object.fromEntries(SWITCHES.map(name => [name, on => typeof on === "boolean"])),
  level: n => whole(n, MOST.level) && n > 0, stars: text => typeof text === "string" && /^[0-3]{0,120}$/.test(text), mails: few, lore: few, poems: few, dish: some => Array.isArray(some) && some.length < 13 && some.every(n => whole(n, 1e7)), firm,
  spells: some => some && typeof some === "object" && !Array.isArray(some) && Object.keys(some).length < 20 && Object.entries(some).every(([name, n]) => /^[a-z]{1,10}$/.test(name) && whole(n, 99)),
  chapter: n => [-1, 0, 1, 2, 3].includes(n), ways: row([36, 36, 36, 12]), told: row(Array(5).fill(999)), endless: row(Array(4).fill(999)), fails: row(Array(4).fill(99)),
  best: rows => Array.isArray(rows) && rows.length <= 10 && rows.every(row => Array.isArray(row) && row.length === 3 && row.every((n, i) => whole(n, [1e7, 120, 1e6][i])) && row[1] > 0),
};

/** -> nur, was in einen Spielstand gehört, oder null, wenn es keiner ist */
export function checked(stand) {
  if (!stand || typeof stand !== "object" || !("level" in stand)) return null;
  const known = Object.keys(RULES).filter(name => name in stand);
  const { level, ways, chapter = 0, endless = [] } = stand;
  if (!known.every(name => RULES[name](stand[name])) || ways && (level !== ways.reduce((sum, n) => sum + n, 1) || chapter === 3 && ways.slice(0, 3).some(n => n < 36) || endless.some((n, c) => n && ways[c] < [36, 36, 36, 12][c]))) return null;
  return Object.fromEntries(known.map(name => [name, stand[name]]));
}
/** Anfangs gab es nur ein Spiel mit einer einzigen Reihe von Leveln. Das ist heute das erste Kapitel. Dasselbe macht chapters in mascot.py. */
export function chapters(stand) {
  if (!stand || typeof stand !== "object" || stand.ways) return stand;
  const { level, stars = "", fails = 0, best = [] } = stand, done = level - 1;
  if (!RULES.level(level) || !RULES.stars(stars) || !whole(fails, 99) || !RULES.best(best)) return stand;   // das fällt gleich in checked durch
  return { ...stand, level: Math.min(36, done) + 1, ways: [Math.min(36, done), 0, 0, 0], told: Array(5).fill(0), fails: [fails, 0, 0, 0], endless: [Math.max(0, done - 36), 0, 0, 0], chapter: done ? 0 : -1,
    stars: stars.slice(0, 36), best: best.map(([score, n, day]) => [score, Math.min(36, n), day]) };
}

const memory = new Map();   // falls der Browser nichts speichern darf
export let lasting = true;
try { localStorage.setItem("dosenrausch-probe", "1"); localStorage.removeItem("dosenrausch-probe"); } catch { lasting = false; }
export const news = new EventTarget();   // meldet "kept", sobald sich ein Spielstand geändert hat

function get(key) {
  if (lasting) try { return localStorage.getItem(key); } catch { /* gesperrt */ }
  return memory.get(key) ?? null;
}
function put(key, text) {
  memory.set(key, text);
  try { localStorage.setItem(key, text); lasting = true; } catch { lasting = false; }
  news.dispatchEvent(new Event("kept"));
}
/** Aus welcher der drei Dosen zuletzt gespielt wurde: 0, 1 oder 2 */
export const playing = () => Math.max(0, ["0", "1", "2"].indexOf(get(LAST)));
/** -> {rev, ...}, {rev: 0} heißt: noch nie gespielt */
export function kept(tin = playing()) {
  let stand = null;
  try { stand = JSON.parse(get(TINS[tin])); } catch { /* beschädigt */ }
  const good = checked(chapters(stand));
  const rev = whole(stand?.rev, 1e12) ? stand.rev : 0;
  return good ? { ...good, rev, ...stand.marks && few12(stand.marks) ? { marks: stand.marks } : {} } : { rev };
}
/** Eine andere Dose als vorher: Ihre Fassung zählt ab der nächsten Million weiter, wie LIFE in mascot.py. So merkt es ein zweiter Tab. */
const reborn = tin => (Math.floor(kept(tin).rev / 1e6) + 1) * 1e6;
const keep = (tin, stand) => put(TINS[tin], JSON.stringify(stand));
export function replace(stand) { keep(playing(), { ...stand, rev: reborn(playing()) + 1 }); }
export function wipe(tin = playing()) {
  const { level, rev } = kept(tin);
  if (level) keep(tin, { rev: reborn(tin) }); else if (!rev) { memory.delete(TINS[tin]); try { localStorage.removeItem(TINS[tin]); } catch { /* dann stand dort auch nichts */ } }   // auch Unlesbares kommt weg
}
/** Das Regal: je Dose das, was auch haul() in feats.js ausrechnet, oder null */
export const tins = () => TINS.map((_, tin) => { const { level, stars = "", day = 0, lore = [], mails = [], best = [], ways, endless, poems = [], firm } = kept(tin); return level ? [level, [...stars].reduce((all, n) => all + Number(n), 0), day, [...stars].filter(n => n === "3").length, lore.length, mails.length, best[0]?.[0] || 0, ways, endless, poems.filter(n => n > 39).length, poems.filter(n => n > 9 && n < 40).length, Number.isFinite(firm?.runs) ? Math.floor(firm.runs) : 0] : null; });
const shown = () => ({ ...kept(), who: "", tin: playing(), tins: tins() });

/** Was sonst der Server antwortet. -> [Status, Inhalt] */
export function answer(path, body) {
  if (path !== "game") return [404, { error: "404" }];
  if (body === undefined) return [200, shown()];
  const sent = JSON.parse(body), tin = sent.pick ?? sent.drop ?? sent.tin ?? 0;
  if (!whole(tin, TINS.length - 1)) return [400, { error: "400" }];
  if ("drop" in sent) wipe(tin);
  if ("pick" in sent) put(LAST, String(tin));
  if ("pick" in sent || "drop" in sent) return [200, shown()];
  const stand = checked(sent), now = kept(tin);
  if (!stand || !whole(sent.mark ?? 0, 1e9)) return [400, { error: "400" }];
  if (sent.rev !== now.rev) return [409, { error: "409" }];   // ein zweiter Tab: Das Spiel gleicht selbst ab
  if (tin !== playing()) put(LAST, String(tin));
  const marks = [...now.marks || [], sent.mark].filter(Boolean).slice(-12);   // daran erkennt das Spiel sein eigenes Speichern wieder
  keep(tin, { ...stand, rev: now.rev + 1, ...marks.length ? { marks } : {} });
  return [200, { rev: now.rev + 1 }];
}
