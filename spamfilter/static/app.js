"use strict";
// Absender und Betreff stammen von Fremden: Sie kommen nur als textContent in die Seite, nie als HTML.

const $ = id => document.getElementById(id);
const number = new Intl.NumberFormat("de-DE");
const score = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const clock = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });
const longDay = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long" });
const shortDay = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short" });
const POLL = 10000;

let overview = null;      // letzter Stand vom Server
let dots = [];            // [id, Wert, Urteil, was sie wirklich war]
let mails = [];           // geladene Zeilen der Liste
let kind = "";            // gewählte Auswahl
let picked = null;        // id der geöffneten Mail
let round = 0;            // nur die Antwort auf die letzte Suche zählt
let first = true;

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "on") for (const [name, handler] of Object.entries(value)) node.addEventListener(name, handler);
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.filter(c => c !== null && c !== undefined));
  return node;
}

function svg(tag, attributes, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

const plural = (n, one, many) => `${number.format(n)} ${n === 1 ? one : many}`;

// --- Server ---

async function api(path, body) {
  let response;
  try {
    response = await fetch("/api/" + path, body === undefined ? {} :
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new Error("Der Filter antwortet nicht. Läuft die Weboberfläche noch?");
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) showLogin();
  if (!response.ok) throw Object.assign(new Error(data.error || "Unerwartete Antwort"), { status: response.status });
  return data;
}

function showLogin() {
  $("app").hidden = true;
  $("login").hidden = false;
  $("password").focus();
}

$("login").addEventListener("submit", async event => {
  event.preventDefault();
  $("login-error").textContent = "";
  try {
    await api("login", { password: $("password").value });
    $("password").value = "";
    first = true;
    await refresh();
  } catch (error) {
    $("login-error").textContent = error.message;
    $("password").select();
  }
});

$("logout").addEventListener("click", async () => {
  await api("logout", {}).catch(() => {});
  location.reload();
});

// --- Überblick ---

const stampOf = o => o && [o.stamp, o.open, o.wrong, o.total, o.spam_from, o.unsure_from].join(" ");

async function refresh() {
  const before = stampOf(overview);
  overview = await api("overview");
  $("login").hidden = true;
  $("app").hidden = false;
  drawOverview();
  if (first || stampOf(overview) !== before) {
    dots = await api("dots");
    drawSieve();
    if (first) {
      first = false;
      await choose(overview.open ? "open" : "all");
      if (mails.length && innerWidth > 900) pick(mails[0].id);
    } else {
      await load(false, true);
    }
  }
}

function drawOverview() {
  const o = overview, learned = o.learned;
  $("machine").textContent = "auf " + o.machine;
  $("running").textContent = o.running ? "läuft" : "steht";
  $("running").classList.toggle("off", !o.running);
  $("mode-dry").setAttribute("aria-pressed", !o.active);
  $("mode-active").setAttribute("aria-pressed", o.active);
  $("trouble").hidden = !o.error;
  $("trouble").textContent = o.error && "Die Konfiguration hat einen Fehler, es gelten die bisherigen Werte. " + o.error;

  const ready = Math.min(learned.spam, learned.ham) >= o.need;
  const days = `In den letzten ${o.days} Tagen`;
  if (!o.total) {
    $("headline").textContent = ready ? `Noch keine Mail ${o.active ? "aussortiert" : "im Probelauf"}.` : "Der Filter lernt noch.";
    $("subline").textContent = ready ? "Sobald neue Post kommt, erscheint sie hier." :
      `Er kennt ${plural(learned.spam, "Spam-Mail", "Spam-Mails")} und ${plural(learned.ham, "erwünschte", "erwünschte")}, ` +
      `nötig sind je ${number.format(o.need)}.`;
  } else {
    $("headline").textContent = `${number.format(o.spam)} von ${plural(o.total, "Mail", "Mails")} ` +
      (o.active ? "aussortiert." : "hätte der Filter aussortiert.");
    $("subline").textContent = `${days}. ` + (o.active ? "" : "Im Probelauf bleibt alles liegen. ") +
      (o.wrong ? `${plural(o.wrong, "Irrtum ist", "Irrtümer sind")} bekannt und gelernt.` : "Bisher ist kein Irrtum bekannt.");
  }
  $("review").hidden = !o.open;
  $("review").textContent = o.open === 1 ? "Eine unsichere Mail ansehen" : `${number.format(o.open)} unsichere Mails durchsehen`;
  $("count-open").textContent = o.open ? number.format(o.open) : "";
  $("count-wrong").textContent = o.wrong ? number.format(o.wrong) : "";

  $("accounts").replaceChildren(...o.accounts.map(a => el("li", {}, el("strong", { textContent: a.name }),
    el("span", { className: "state", textContent: accountState(a) }))));
  $("learned").textContent = `Gelernt hat der Filter aus ${plural(learned.spam, "Spam-Mail", "Spam-Mails")} und ` +
    `${plural(learned.ham, "erwünschten Mail", "erwünschten Mails")}. Er kennt ${plural(learned.contacts, "Kontakt", "Kontakte")}, ` +
    "denen du selbst geschrieben hast.";
  $("version").textContent = "Version " + o.version;
}

function accountState(a) {
  const seen = a.ok === null ? "noch nie geprüft" : "zuletzt geprüft " + ago(a.ok);
  return a.wanted >= overview.need_wanted ? `${a.user}, ${seen}` :
    `${a.user}, ${seen}. Filtert noch nicht: ${number.format(a.wanted)} von ${number.format(overview.need_wanted)} erwünschten Mails gelernt.`;
}

function ago(seconds) {
  const minutes = Math.round((Date.now() / 1000 - seconds) / 60);
  if (minutes < 1) return "gerade eben";
  if (minutes < 60) return `vor ${minutes} min`;
  const date = new Date(seconds * 1000);
  return (minutes < 1440 ? "um " : `am ${longDay.format(date)} um `) + clock.format(date);
}

$("review").addEventListener("click", () => {
  choose("open");
  $("kinds").scrollIntoView({ behavior: "smooth", block: "start" });
});

// --- Das Sieb: jede Mail ein Punkt auf der Skala von erwünscht bis Spam ---

// Die Farbe sagt, was die Mail ist, der Ort, wofür der Filter sie hielt. Ein Ring heißt: Beides passt nicht zusammen.
const isWrong = ([, , label, truth]) => label !== "unsure" && truth !== null && truth !== label;

function drawSieve() {
  const box = $("sieve"), width = Math.max(280, box.clientWidth || box.parentElement.clientWidth);
  const small = width < 620, size = small ? 7 : 8, pitch = size + 3, rows = small ? 11 : 13;
  const columns = Math.floor(width / pitch), top = 24, floor = top + rows * pitch, height = floor + 30;
  const left = (width - columns * pitch) / 2;
  box.setAttribute("viewBox", `0 0 ${width} ${height}`);
  box.style.height = height + "px";
  // Jeder Bereich bekommt ganze Spalten, damit kein Punkt auf der falschen Seite einer Schwelle steht.
  const values = [0, overview.unsure_from, overview.spam_from, 1], edges = values.map(v => Math.round(v * columns));
  const columnOf = value => {
    const zone = value >= values[2] ? 2 : value >= values[1] ? 1 : 0, from = edges[zone], many = Math.max(1, edges[zone + 1] - from);
    const part = (value - values[zone]) / (values[zone + 1] - values[zone] || 1);
    return Math.min(columns - 1, from + Math.min(many - 1, Math.floor(part * many)));
  };
  const piles = Array.from({ length: columns }, () => []);
  for (const dot of dots) piles[columnOf(dot[1])].push(dot);
  const marks = [svg("line", { class: "axis", x1: 0, x2: width, y1: floor + 2, y2: floor + 2 })];
  for (const [zone, name] of [[1, "unsicher"], [2, "Spam"]]) {
    const value = values[zone], at = Math.round(left + edges[zone] * pitch) - .5;
    marks.push(svg("line", { class: "limit", x1: at, x2: at, y1: top - 6, y2: floor + 2 }),
      svg("text", { x: at, y: top - 12, "text-anchor": value > .7 && small ? "end" : "middle" }, `${name} ab ${String(value).replace(".", ",")}`));
  }
  const many = label => number.format(dots.filter(dot => dot[2] === label).length), below = floor + 22;
  marks.push(svg("text", { class: "sum", x: 0, y: below }, many("ham") + " erwünscht"),
    svg("text", { class: "sum", x: left + (edges[1] + edges[2]) / 2 * pitch, y: below, "text-anchor": "middle" }, many("unsure") + " unsicher"),
    svg("text", { class: "sum", x: width, y: below, "text-anchor": "end" }, many("spam") + " Spam"));
  piles.forEach((pile, column) => {
    // Hohe Stapel enden oben. Irrtümer zuerst, damit sie nie verschwinden, dann die neuesten.
    const shown = pile.length > rows ? [...pile].sort((a, b) => isWrong(b) - isWrong(a) || b[0] - a[0]).slice(0, rows) : pile;
    shown.forEach((dot, row) => {
      const mark = svg("circle", { class: (dot[3] || dot[2]) + (isWrong(dot) ? " wrong" : ""), "data-id": dot[0], r: isWrong(dot) ? size / 2 - 1 : size / 2,
        cx: left + column * pitch + pitch / 2, cy: floor - row * pitch - pitch / 2 });
      mark.style.setProperty("--wait", Math.round(row * 35 + Math.random() * 260) + "ms");
      marks.push(mark);
    });
  });
  const title = $("sieve-title");
  title.textContent = `${plural(dots.length, "Mail", "Mails")} nach ihrem Wert von 0, erwünscht, bis 1, Spam. Dieselben Mails stehen in der Liste darunter.`;
  box.replaceChildren(title, ...marks);
  $("sieve-box").classList.toggle("fresh", first && dots.length > 0);
  $("sieve-box").hidden = !dots.length;
  markDot();
}

function markDot() {
  for (const old of $("sieve").querySelectorAll(".picked")) old.classList.remove("picked");
  if (picked) $("sieve").querySelector(`[data-id="${picked}"]`)?.classList.add("picked");
}

const known = new Map();   // id -> Mail, für die Sprechblase

async function getMail(id) {
  if (!known.has(id)) known.set(id, await api("mails/" + id));
  return known.get(id);
}

let hovered = null;
$("sieve").addEventListener("pointerover", async event => {
  const id = Number(event.target.dataset?.id);
  hovered = id || null;
  $("tip").hidden = true;
  if (!id) return;
  const mail = await getMail(id).catch(() => null);
  if (!mail || hovered !== id) return;
  const tip = $("tip"), at = event.target.getBoundingClientRect();
  tip.replaceChildren(el("b", { textContent: mail.subject || "(ohne Betreff)" }), el("span", { textContent: mail.sender }),
    el("span", { textContent: `Wert ${score.format(mail.score)}` }));
  tip.hidden = false;
  tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, at.left + at.width / 2 - tip.offsetWidth / 2)) + "px";
  tip.style.top = (at.top - tip.offsetHeight - 10 < 8 ? at.bottom + 10 : at.top - tip.offsetHeight - 10) + "px";
});
$("sieve").addEventListener("pointerleave", () => { hovered = null; $("tip").hidden = true; });
$("sieve").addEventListener("click", event => {
  const id = Number(event.target.dataset?.id);
  if (id) pick(id, true);
});
let resizing = 0;
let lastWidth = innerWidth;
addEventListener("resize", () => {
  if (innerWidth === lastWidth) return;   // auf dem Telefon ändert schon das Scrollen die Höhe
  lastWidth = innerWidth;
  clearTimeout(resizing);
  resizing = setTimeout(() => overview && drawSieve(), 120);
});

// --- Liste ---

const EMPTY = {
  open: "Alles klar: Es wartet keine unsichere Mail auf deine Entscheidung.",
  spam: "Noch kein Spam erkannt.",
  ham: "Noch keine erwünschte Mail beurteilt.",
  wrong: "Kein Irrtum bekannt. Hier stehen Mails, bei denen der Filter falsch lag.",
  all: "Noch keine Mail beurteilt.",
};

function choose(next) {
  kind = next;
  for (const button of $("kinds").children) button.setAttribute("aria-pressed", button.dataset.kind === kind);
  return load(false);
}

$("kinds").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (button) choose(button.dataset.kind);
});

let typing = 0;
$("search").addEventListener("input", () => {
  clearTimeout(typing);
  typing = setTimeout(() => load(false), 200);
});
$("more").addEventListener("click", () => load(true));

async function load(more, quiet) {
  const mine = ++round;
  if (!quiet) $("mails").classList.add("loading");
  const query = new URLSearchParams({ kind, text: $("search").value.trim() });
  if (more && mails.length) query.set("before", mails[mails.length - 1].id);
  try {
    const found = await api("mails?" + query);
    if (mine !== round) return;
    $("more").hidden = found.length < 50;
    if (quiet && mails.length > 50) return;   // wer weiter unten liest, behält seine Liste
    mails = more ? mails.concat(found) : found;
    drawList();
  } catch (error) {
    if (error.status !== 401) toast(error.message, true);
  } finally {
    if (mine === round) $("mails").classList.remove("loading");
  }
}

function dayName(date) {
  const today = new Date(), days = Math.round((new Date(today).setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 864e5);
  return days === 0 ? "Heute" : days === 1 ? "Gestern" : longDay.format(date);
}

const truthOf = mail => mail.fixed || mail.truth;

function note(mail) {
  const truth = truthOf(mail);
  if (truth && truth !== mail.label) return truth === "spam" ? "war Spam" : "war erwünscht";
  return mail.reason === "gelernt" ? score.format(mail.score) : mail.reason;
}

function drawList() {
  const focused = document.activeElement?.closest?.(".mail")?.dataset.id;
  const rows = [];
  const sparse = kind === "open" || kind === "wrong";   // wenige Mails aus vielen Tagen: das Datum steht in der Zeile
  let day = "";
  for (const mail of mails) {
    const date = new Date(mail.ts * 1000), name = dayName(date);
    if (!sparse && name !== day) rows.push(el("li", { className: "day", textContent: day = name }));
    const row = el("li", { className: "mail" + (mail.id === picked ? " picked" : "") },
      el("button", { className: "open-mail", type: "button", on: { click: () => pick(mail.id) } },
        el("i", { className: "dot " + (truthOf(mail) || mail.label) }),
        el("span", { className: "title", textContent: mail.subject || "(ohne Betreff)" }),
        el("span", { className: "at", textContent: sparse && name !== "Heute" ? shortDay.format(date) : clock.format(date) }),
        el("span", { className: "from", textContent: mail.sender }),
        el("span", { className: "note", textContent: note(mail) })),
      kind === "open" ? el("div", { className: "quick" }, ...verdictButtons(mail)) : null);
    row.dataset.id = mail.id;
    rows.push(row);
  }
  $("mails").replaceChildren(...rows);
  $("mails").hidden = !mails.length;
  $("empty").hidden = mails.length > 0;
  $("empty").textContent = $("search").value.trim() ? "Keine Mail mit diesem Absender oder Betreff." : EMPTY[kind];
  if (focused) $("mails").querySelector(`[data-id="${focused}"] .open-mail`)?.focus({ preventScroll: true });
}

// --- Entscheiden ---

function verdictButtons(mail) {
  const truth = truthOf(mail);
  return [["Spam", true], ["Erwünscht", false]].map(([text, spam]) => el("button", {
    className: "verdict", type: "button", textContent: text, "aria-pressed": String(truth === (spam ? "spam" : "ham")),
    on: { click: () => decide(mail, spam) },
  }));
}

const RESULTS = {
  moved: { true: "Liegt jetzt im Spamordner. Der Filter lernt daraus.", false: "Liegt jetzt im Posteingang. Der Filter lernt daraus." },
  there: { true: "Bleibt im Spamordner. Der Filter lernt daraus.", false: "Bleibt im Posteingang. Der Filter lernt daraus." },
  gone: { true: "Als Spam vermerkt. Die Mail liegt weder im Posteingang noch im Spamordner.",
    false: "Als erwünscht vermerkt. Die Mail liegt weder im Posteingang noch im Spamordner." },
};

let queue = Promise.resolve();   // eine Korrektur nach der anderen, der Nutzer muss nicht warten

function decide(mail, spam) {
  const before = mail.fixed, position = mails.findIndex(m => m.id === mail.id);
  if (before === (spam ? "spam" : "ham")) return;
  const set = value => {
    for (const one of [mail, known.get(mail.id), mails.find(m => m.id === mail.id)]) if (one) one.fixed = value;
  };
  set(spam ? "spam" : "ham");
  toast("Wird umsortiert …");
  let next = null;
  if (kind === "open" && position >= 0) {   // erledigt, weiter mit der nächsten
    mails.splice(position, 1);
    next = mails[Math.min(position, mails.length - 1)] || null;
  }
  drawList();
  if (next && picked === mail.id) pick(next.id);
  else if (picked === mail.id) drawDetail(known.get(mail.id) || mail);
  queue = queue.then(async () => {
    try {
      const { result } = await api("mails/" + mail.id, { spam });
      toast(RESULTS[result][spam]);
      await refresh();
    } catch (error) {
      set(before);
      toast(error.message, true);
      await load(false);
      if (picked === mail.id) drawDetail(known.get(mail.id) || mail);
    }
  });
}

// --- Begründung ---

const REASONS = {
  "Sperrliste": "Dieser Absender steht auf deiner Sperrliste.",
  "Freigabeliste": "Dieser Absender steht auf deiner Freigabeliste.",
  "bekannter Kontakt": "Du hast dieser Adresse schon geschrieben, deshalb bleibt ihre Post im Posteingang.",
  "bekannter Absender": "Von diesem Absender kam schon Erwünschtes und noch nie Spam, und er ist nachweislich echt.",
  "zurückgeholt": "Du hast diese Mail aus dem Spamordner zurückgeholt. Der Filter lässt sie seitdem in Ruhe.",
};

function result(mail) {
  const value = `Wert ${score.format(mail.score)}`, spam = mail.label === "spam";
  if (mail.action === "Probelauf") {
    return { spam: `${value}: hätte der Filter in den Spamordner gelegt.`, unsure: `${value}: unsicher, bleibt im Posteingang.`,
      ham: `${value}: erwünscht.` }[mail.label];
  }
  const where = {
    "verschoben": "liegt im Spamordner.", "behalten": mail.label === "unsure" ? "unsicher, blieb deshalb im Posteingang." : "blieb im Posteingang.",
    "andere Maschine": { spam: "Spam", unsure: "unsicher", ham: "erwünscht" }[mail.label] + ", entschieden hat das die andere Maschine.", "war schon weg": "war beim Verschieben schon weg.",
    "nicht verschiebbar": "sollte in den Spamordner, der Mailserver hat das abgelehnt.",
  }[mail.action] || mail.action;
  return `${value}: ${spam && mail.action === "verschoben" ? "Spam, " : ""}${where}`;
}

async function pick(id, scroll) {
  picked = id;
  for (const row of $("mails").querySelectorAll(".mail")) row.classList.toggle("picked", Number(row.dataset.id) === id);
  markDot();
  try {
    const mail = await getMail(id);
    if (picked === id) drawDetail(mail);
    if (scroll && innerWidth > 900 && $("detail").getBoundingClientRect().top > innerHeight - 260) {
      $("detail").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    }
  } catch (error) {
    if (error.status !== 401) toast(error.message, true);
  }
}

function close() {
  picked = null;
  $("detail").classList.remove("shown");
  markDot();
  drawList();
  drawStart();
}

function drawStart() {
  $("detail").replaceChildren(el("p", { className: "start", textContent:
    "Wähle eine Mail, dann steht hier, warum der Filter so entschieden hat. " +
    "Mit den Pfeiltasten geht es durch die Liste, S heißt Spam, E heißt erwünscht." }));
}

function drawDetail(mail) {
  const parts = [
    el("button", { className: "plain close", type: "button", textContent: "Schließen", on: { click: close } }),
    el("h2", { textContent: mail.subject || "(ohne Betreff)" }),
    el("p", { className: "from", textContent: `${mail.sender || "ohne Absender"}, ${dayName(new Date(mail.ts * 1000)).replace(/^(Heute|Gestern)/, w => w.toLowerCase())} ` +
      `${clock.format(new Date(mail.ts * 1000))}, Postfach ${mail.account}` }),
    el("p", { className: "result", textContent: mail.reason === "gelernt" ? result(mail) : REASONS[mail.reason] || mail.reason }),
    el("div", { className: "choice" }, ...verdictButtons(mail)),
    el("p", { className: "choice-help", textContent: "Spam kommt in den Spamordner, Erwünschtes in den Posteingang. Beides lernt der Filter." }),
  ];
  if (mail.clues.length) {
    parts.push(el("h3", { textContent: "Was den Ausschlag gab" }),
      el("div", { className: "ends" }, el("span", { textContent: "spricht für erwünscht" }), el("span", { textContent: "spricht für Spam" })));
    for (const [text, p] of mail.clues) {
      const bar = el("i", { className: p < .5 ? "ham" : "spam" });
      bar.style.width = Math.abs(p - .5) * 100 + "%";
      parts.push(el("div", { className: "clue" },
        el("div", { className: "what" }, el("span", { textContent: text }), el("span", { textContent: Math.round(p * 100) + " %" })),
        el("div", { className: "scale" }, bar)));
    }
  }
  $("detail").replaceChildren(...parts);
  $("detail").classList.add("shown");
  $("detail").scrollTop = 0;
}

addEventListener("keydown", event => {
  if ($("app").hidden || $("confirm").open || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === "Escape") {
    if (event.target === $("search")) $("search").blur();
    else if (picked) close();
    return;
  }
  if (event.target.matches("input")) return;
  const position = mails.findIndex(m => m.id === picked);
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    const next = mails[position < 0 ? 0 : position + (event.key === "ArrowDown" ? 1 : -1)];
    if (!next) return;
    event.preventDefault();
    pick(next.id);
    const row = $("mails").querySelector(`[data-id="${next.id}"]`);
    row.scrollIntoView({ block: "nearest" });
    row.querySelector(".open-mail").focus({ preventScroll: true });
  } else if (picked && (event.key === "s" || event.key === "e")) {
    decide(mails[position] || known.get(picked), event.key === "s");
  } else if (event.key === "/") {
    event.preventDefault();
    $("search").focus();
  }
});

// --- Probelauf und aktiv ---

function ask(title, text, yes) {
  $("confirm-title").textContent = title;
  $("confirm-text").textContent = text;
  $("confirm-yes").textContent = yes;
  $("confirm").showModal();
  return new Promise(resolve => {
    $("confirm-yes").onclick = () => { $("confirm").close(); resolve(true); };
    $("confirm-no").onclick = () => $("confirm").close();
    $("confirm").onclose = () => resolve(false);
  });
}

async function activate(active) {
  if (overview.active === active) return;
  if (active && !await ask("Filter aktivieren?",
    "Er legt Spam ab jetzt in den Spamordner. Gelöscht wird nie etwas, und du kannst jederzeit in den Probelauf zurück.", "Aktivieren")) return;
  try {
    overview = await api("active", { active });
    drawOverview();
    toast(active ? "Aktiv. Ein laufender Filter übernimmt das in etwa zehn Sekunden und startet neu." :
      "Probelauf. Nach etwa zehn Sekunden verschiebt der Filter nichts mehr.");
  } catch (error) {
    toast(error.message, true);
  }
}
$("mode-dry").addEventListener("click", () => activate(false));
$("mode-active").addEventListener("click", () => activate(true));

let toasting = 0;
function toast(text, bad) {
  $("toast").textContent = text;
  $("toast").classList.toggle("bad", Boolean(bad));
  $("toast").hidden = false;
  clearTimeout(toasting);
  toasting = setTimeout(() => { $("toast").hidden = true; }, bad ? 8000 : 4500);
}

// --- Los ---

async function poll() {
  if (!document.hidden && !$("app").hidden) {
    try {
      await refresh();
    } catch (error) {
      if (error.status !== 401) {
        $("running").textContent = "keine Verbindung";
        $("running").classList.add("off");
      }
    }
  }
  setTimeout(poll, POLL);
}

drawStart();
refresh().catch(error => { if (error.status !== 401) { showLogin(); $("login-error").textContent = error.message; } });
setTimeout(poll, POLL);
