// Der Spielstand im Browser. Geprüft wird er wie auf dem Server (play in web.py), denn er kann aus einer Datei kommen.

const KEY = "dosenrausch";
const MOST = { level: 999, fails: 99, moves: 99, counted: 1e9, spent: 1e15, day: 1e6, streak: 9999, seen: 999, wins: 999, pig: 99, wheel: 1e6, season: 1e5, meat: 9999 };
const SWITCHES = ["sound", "music", "open", "plain", "gold"];
const whole = (n, most) => Number.isInteger(n) && n >= 0 && n <= most;
const few = some => Array.isArray(some) && some.length < 100 && some.every(n => whole(n, 99));
const RULES = {
  ...Object.fromEntries(Object.entries(MOST).map(([name, most]) => [name, n => whole(n, most)])), ...Object.fromEntries(SWITCHES.map(name => [name, on => typeof on === "boolean"])),
  level: n => whole(n, MOST.level) && n > 0, stars: text => typeof text === "string" && /^[0-3]{0,999}$/.test(text), mails: few, lore: few,
  spells: some => some && typeof some === "object" && !Array.isArray(some) && Object.keys(some).length < 20 && Object.entries(some).every(([name, n]) => /^[a-z]{1,10}$/.test(name) && whole(n, 99)),
  best: rows => Array.isArray(rows) && rows.length <= 10 && rows.every(row => Array.isArray(row) && row.length === 3 && row.every((n, i) => whole(n, [1e7, 999, 1e6][i]))),
};

/** -> nur, was in einen Spielstand gehört, oder null, wenn es keiner ist */
export function checked(stand) {
  if (!stand || typeof stand !== "object" || !("level" in stand)) return null;
  const known = Object.keys(RULES).filter(name => name in stand);
  return known.every(name => RULES[name](stand[name])) ? Object.fromEntries(known.map(name => [name, stand[name]])) : null;
}

let memory = null;   // falls der Browser nichts speichern darf
export let lasting = true;

/** -> {rev, ...}, {rev: 0} heißt: noch nie gespielt */
export function kept() {
  let stand = memory;
  if (lasting) try { stand = JSON.parse(localStorage.getItem(KEY)); } catch { /* gesperrt oder beschädigt */ }
  const good = checked(stand);
  return good ? { ...good, rev: whole(stand.rev, 1e9) ? stand.rev : 0 } : { rev: 0 };
}
function put(stand) {
  memory = stand;
  try { localStorage.setItem(KEY, JSON.stringify(stand)); lasting = true; } catch { lasting = false; }
}
export function replace(stand) { put({ ...stand, rev: kept().rev + 1 }); }
export function wipe() {
  memory = null;
  try { localStorage.removeItem(KEY); } catch { /* dann stand dort auch nichts */ }
}

/** Was sonst der Server antwortet. -> [Status, Inhalt] */
export function answer(path, body) {
  if (path !== "game") return [404, { error: "404" }];
  const now = kept();
  if (body === undefined) return [200, { ...now, who: "" }];
  const sent = JSON.parse(body), stand = checked(sent);
  if (!stand) return [400, { error: "400" }];
  if (sent.rev !== now.rev) return [409, { error: "409" }];   // ein zweiter Tab: Das Spiel gleicht selbst ab
  put({ ...stand, rev: now.rev + 1 });
  return [200, { rev: now.rev + 1 }];
}
