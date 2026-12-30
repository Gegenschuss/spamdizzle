// Was in der App-Demo antwortet, wo im Programm der Server steht. Den Anfang liefert das richtige Programm (stand.py), hier wird nur
// weitergerechnet, was jemand anklickt. Welche Form eine Antwort hat, bestimmt web.py, und test_demo.py vergleicht beide.

const PAGE = 50, DAY = 86400, HOUR = 3600, WINDOW = 30 * DAY, MOST_LOOKS = 40;
const KINDS = { all: () => true, spam: mail => mail.label === "spam", ham: mail => mail.label === "ham", open: mail => mail.label === "unsure" && !mail.truth,
  wrong: mail => mail.label !== "unsure" && Boolean(mail.truth) && mail.truth !== mail.label };
const ENTRY = /^[^\s@,*]*@?[^\s@,*]+\.[^\s@,*.]+$/;

const without = (one, ...names) => Object.fromEntries(Object.entries(one).filter(([name]) => !names.includes(name)));

export class Refusal extends Error {
  constructor(status, text) { super(text); this.status = status; }
}

/** stand: der eingefrorene Anfang. kept: was seither geändert wurde, ein einfaches Objekt zum Aufheben. say: übersetzt, now: Sekunden,
 *  game: der Spielstand aus saves.js -> answer(Weg, Inhalt) */
export function office(stand, kept, { say = text => text, now = () => Date.now() / 1000, game = () => [404, {}] } = {}) {
  const start = { fixed: {}, settled: [], hushed: [], general: {}, books: stand.settings.books, dieter: stand.settings.dieter, cheered: {}, clicks: 0,
    accounts: stand.settings.accounts.map(account => ({ ...account, origin: account.name })) };
  for (const [name, value] of Object.entries(start)) kept[name] ??= structuredClone(value);
  const refuse = (status, text) => { throw new Refusal(status, stand.says[text] || say(text)); };
  const cannot = () => refuse(400, "Das geht in der Demo nicht, dahinter steckt hier kein echter Filter.");

  // --- Die Zeit: Die neuesten Mails kamen eben erst, alle anderen zu ihrer Uhrzeit an den Tagen davor ---

  const opened = now(), today = new Date(opened * 1000), border = stand.mails[0].id - stand.fresh, noon = Math.floor(stand.made / DAY);
  const local = (ts, back) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + Math.floor(ts / DAY) - noon - back, 0, 0, ts % DAY).getTime() / 1000;
  const old = stand.mails.find(mail => mail.id <= border);
  let back = 0;
  if (old) while (local(old.ts, back) > opened - 10 * HOUR) back++;
  const when = (ts, id) => id > border ? Math.round(opened - (stand.made - ts)) : local(ts, back);

  // --- Mails ---

  const general = () => ({ ...stand.settings.general, ...kept.general });
  const owner = origin => kept.accounts.find(account => account.origin === origin);
  const hidden = mail => owner(mail.account)?.private ?? stand.settings.accounts.find(account => account.name === mail.account).private;
  const times = new Map(stand.mails.map(mail => [mail.id, when(mail.ts, mail.id)]));
  const look = mail => {
    const fixed = kept.fixed[mail.id] || mail.fixed, hushed = kept.hushed.includes(mail.account);
    return { ...mail, ts: times.get(mail.id), origin: mail.account, account: owner(mail.account)?.name ?? mail.account, fixed, truth: fixed || mail.truth, ...hushed && { sender: "", subject: "", clues: [], domain: "" } };
  };
  const all = () => stand.mails.map(look);
  const shown = mail => ({ ...without(mail, "origin", "domain", "clues"), hushed: !mail.sender && !mail.subject });
  const find = id => {
    const mail = stand.mails.find(one => one.id === Number(id));
    if (!mail) refuse(404, "Diese Entscheidung ist nicht mehr gespeichert.");
    if (hidden(mail)) refuse(403, "Dieses Postfach gehört jemand anderem. Du siehst davon nur Zahlen.");
    return look(mail);
  };
  /** Der Text einer Mail: Im Programm kommt er frisch aus dem Postfach */
  const letter = mail => (mail.sender ? stand.texts[mail.sender] : refuse(403, "Von dieser Mail stehen Absender und Betreff nicht im Protokoll. Deshalb zeigt der Filter auch ihren Text nicht."));
  const doubts = () => stand.doubts.filter(({ key, id }) => !kept.settled.includes(key) && !kept.fixed[id]);
  /** Umsortieren -> lag sie schon dort? */
  const move = (mail, spam) => {
    const there = (mail.fixed ? mail.fixed === "spam" : mail.label === "spam" && mail.action === "verschoben") === spam;
    kept.fixed[mail.id] = spam ? "spam" : "ham";
    return { result: there ? "there" : "moved" };
  };

  function list(query) {
    const { kind = "all", text = "", before = "", account = "" } = Object.fromEntries(query), words = text.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
    return all().filter(mail => KINDS[kind](mail) && !hidden({ account: mail.origin }) && (!before || mail.id < Number(before)) && (!account || mail.account === account) &&
      words.every(word => mail.sender.toLowerCase().includes(word) || mail.subject.toLowerCase().includes(word))).slice(0, PAGE).map(shown);
  }

  const dots = () => all().filter(mail => mail.ts > now() - WINDOW).reverse().map(mail => {
    const secret = hidden({ account: mail.origin });
    return { id: mail.id, score: Math.round(mail.score * 1e4) / 1e4, label: mail.label, truth: mail.truth, ts: mail.ts, account: mail.account, dry: mail.action === "Probelauf",
      moved: mail.label === "spam" && mail.action === "verschoben", learned: mail.reason === "gelernt", hidden: secret, from: !secret && [mail.label, mail.truth].includes("spam") ? mail.domain : "" };
  });

  function overview() {
    const { active, spam_threshold: spam_from, unsure_threshold: unsure_from, min_trained: need, ham_days, serious, game: playing } = general(), learned = { ...stand.overview.learned };
    for (const label of Object.values(kept.fixed)) learned[label]++;
    return { ...stand.overview, active, spam_from, unsure_from, need, ham_days, learned, doubts: doubts().length, stamp: `${stand.overview.stamp} ${kept.clicks}`,
      accounts: kept.accounts.map(({ origin, name, user, active: on, private: closed }) => ({ ...stand.overview.accounts.find(one => one.name === origin), name, user, active: on, private: closed, ok: now() })),
      medals: serious ? [] : stand.overview.medals.map(([costume, what, goal, have, at]) => [costume, what, goal, have, kept.cheered[costume] || at]),
      belly: serious || !playing || game("game")[1].level ? 0 : 12 };   // wer drüben schon gespielt hat, den lockt hier kein voller Bauch
  }

  // --- Einstellungen ---

  const settings = () => ({ ...stand.settings, general: general(), accounts: kept.accounts.map(one => without(one, "origin")), books: kept.books, dieter: kept.dieter });

  function save(changes) {
    const values = general();
    for (const [name, value] of Object.entries(changes)) {
      if (name === "allow" || name === "block") {
        const wrong = value.add.find(entry => !ENTRY.test(entry));
        if (wrong) throw new Refusal(400, say("„{0}“ ist keine Adresse oder Domain.").replace("{0}", wrong));
        kept.general[name] = [...values[name].filter(entry => !value.remove.includes(entry)), ...value.add.filter(entry => !values[name].includes(entry))];
      } else kept.general[name] = name === "imprint" ? value.trim() : value;
    }
    return settings();
  }

  function sender(id, listed) {
    const address = find(id).sender.toLowerCase(), values = general();
    for (const name of ["allow", "block"]) kept.general[name] = values[name].filter(entry => entry !== address).concat(name === listed ? address : []);
    return { address };
  }

  function account(data) {
    const old = !data.new && kept.accounts.find(one => one.name === data.name), { rename, password, name } = data, changes = without(data, "rename", "password", "name", "new");
    if (!old || password || ["host", "user", "port", "security"].some(key => key in changes && changes[key] !== old[key])) cannot();   // das hieße, sich irgendwo anzumelden
    if (rename && rename !== name && kept.accounts.some(one => one.name === rename)) refuse(400, "Ein Postfach mit dieser Bezeichnung gibt es schon.");
    if (old.private && changes.private === false) kept.hushed.push(old.origin);   // was bis hierher kam, geht niemand anderen etwas an
    Object.assign(old, changes, rename && { name: rename });
    return settings();
  }

  function dress(data) {
    const { dieter } = kept, looks = new Map(dieter.looks);
    if (data.cheered) {
      for (const costume of data.cheered) kept.cheered[costume] ||= Math.round(now());
      return {};
    }
    if ("photo" in data) return {};
    if ("name" in data) dieter.name = data.name.trim().slice(0, 24) || dieter.name;
    if ("on" in data) dieter.on = data.on;
    if ("keep" in data) {
      looks.set(data.keep, data.look);
      if (looks.size > MOST_LOOKS) refuse(400, "Der Schrank ist voll. Wirf erst ein altes Kostüm weg.");
    }
    if ("drop" in data) looks.delete(data.drop);
    if ("rename" in data && data.to !== data.rename && looks.has(data.to)) refuse(409, "Ein Kostüm mit diesem Namen gibt es schon.");
    dieter.looks = [...looks].map(([name, look]) => [name === data.rename ? data.to : name, look]);
    return dieter;
  }

  const removed = (rows, name) => { const at = rows.findIndex(one => one.name === name); if (at >= 0) rows.splice(at, 1); return settings(); };
  const GET = { overview, dots, settings, mails: list, words: () => stand.words, doubts: () => doubts().map(doubt => ({ ...without(doubt, "id"), ts: when(doubt.ts, doubt.id) })) };
  const POST = {
    settings: save, accounts: account, dieter: dress, met: () => ({}), login: () => ({}), logout: () => ({}),
    doubts: ({ key, spam }) => {
      const doubt = doubts().find(one => one.key === key) || refuse(404, "Diese Entscheidung ist nicht mehr gespeichert.");
      kept.settled.push(key);
      return doubt.label === (spam ? "spam" : "ham") ? { result: "kept" } : move(find(doubt.id), spam);
    },
    "accounts/check": ({ name }) => { const one = kept.accounts.find(old => old.name === name) || cannot(); return { ...stand.looks[one.origin], maybe: one.maybe_folder, news: one.news_folder }; },
    "accounts/delete": ({ name }) => { if (kept.general.alert === name) kept.general.alert = ""; return removed(kept.accounts, name); },
    "books/delete": ({ name }) => removed(kept.books, name),
    "books/sync": ({ name }) => { kept.books.find(book => book.name === name).ok = now(); return settings(); },
  };

  return function answer(path, body) {
    const [way, query] = path.split("?"), [, id, more] = way.match(/^mails\/(\d+)(\/sender)?$/) || [], [, seen, key] = way.match(/^(?:mails\/(\d+)|doubts\/(\w+))\/text$/) || [];
    try {
      if (way === "game") return game(way, body);
      if (body === undefined) {
        if (seen) return [200, letter(find(seen))];
        if (key) return [200, letter(find((doubts().find(one => one.key === key) || refuse(404, "Diese Entscheidung ist nicht mehr gespeichert.")).id))];
        if (id) { const mail = find(id); return [200, { ...shown(mail), clues: mail.clues }]; }
        return way in GET ? [200, GET[way](new URLSearchParams(query))] : cannot();
      }
      const data = typeof body === "string" ? JSON.parse(body) : null;   // sonst eine Datei: eine Mail zum Prüfen oder ein Umzug
      if (!data || !id && !(way in POST)) cannot();
      kept.clicks++;
      return [200, id ? more ? sender(id, data.list) : move(find(id), data.spam) : POST[way](data)];
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      return [error.status, { error: error.message }];
    }
  };
}
