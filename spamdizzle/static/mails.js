// Mails: Liste, Begründung und Korrektur

import { chomp, spit } from "./dieter.js";
import { $, api, bare, busy, chosen, clock, complain, cover, dayName, el, isOpen, isToday, keepFocus, kindOf, NAMES, narrow, number, once, plural, refresh, score, sentences, serious, shortDay, state, t, toast, tone, uncover } from "./core.js";

const PAGE = 50;
const known = new Map();   // id -> Mail mit Begründung
let mails = [];
let kind = "";
let shown = "";            // zu welchem Reiter gehört, was gerade dasteht? Bis die Antwort da ist, zum vorigen
let picked = null;
let round = 0;             // nur die Antwort auf die letzte Suche zählt
let stamp = "";
let doubts = null;         // gelernte Mails, denen der Filter nicht traut, solange ihre Liste offen ist
let asked = "";            // die davon, die gerade offen ist
const settling = new Set();   // davon gerade entschieden, der Server weiß es noch nicht
const deciding = new Map();   // ebenso bei beurteilten Mails: id -> "spam" oder "ham"
const now = () => state.overview.stamp + "/" + state.overview.doubts;
let before = null;         // die Auswahl vor der Suche. Gesucht wird erst einmal überall.
const DAYS = 90;           // so weit reicht das Protokoll, siehe JOURNAL_SECONDS in store.py
/** Reiter, Suche und offene Mail überstehen das Neuladen. Sie hängen am Eintrag im Verlauf, nicht im Speicher des Browsers. */
let noting = 0;
function remember() {
  clearTimeout(noting);   // Safari erlaubt nur hundert Einträge in dreißig Sekunden
  noting = setTimeout(() => { if (kind && location.hash === "#mails") history.replaceState({ ...history.state, mails: [kind, $("search").value, picked, state.overview.who] }, ""); }, 300);
}
let fresh = true;          // nur einmal nach dem Laden, nicht nach jedem Wechsel des Postfachs

const EMPTY = {
  open: tone("Hier riecht nichts komisch: Es wartet keine unsichere Mail auf dich.", "Alles klar: Es wartet keine unsichere Mail auf deine Entscheidung."),
  spam: tone("Noch kein Spam erkannt. Dieter wetzt schon die Gabel.", "Noch kein Spam erkannt."),
  ham: t("Noch keine erwünschte Mail beurteilt."),
  wrong: tone("Kein Irrtum bekannt. Lag der Filter einmal falsch, steht es hier, und Dieter wird rot.", "Kein Irrtum bekannt. Lag der Filter einmal falsch, steht es hier."),
  all: tone("Noch keine Mail beurteilt. Der Teller ist leer.", "Noch keine Mail beurteilt."),
  doubt: tone("Alles gut verdaut, Dieter hat keine Fragen mehr.", "Keine Zweifel mehr. Alles Gelernte passt zusammen."),
};

/** all: auch eine offene Riechprobe schließen, etwa nach der Anmeldung */
export function resetMails(all) {
  mails = [];
  kind = shown = asked = "";
  picked = null;
  letters.clear();
  stamp = "";
  fresh ||= all;
  uncover();
  known.clear();
  if (all || !$("sniffed")) drawStart();
}

export async function drawMails(entering, id) {
  if (id === "unsicher") {   // von der Übersicht aus
    history.replaceState(null, "", "#mails");
    select("open");
    $("search").value = "";
    before = null;
    await load(false);
    if (mails.length && !narrow()) pick(mails[0].id);
    return;
  }
  if (id === "zweifel") {
    history.replaceState(null, "", "#mails");
    $("search").value = "";
    before = null;
    select(state.overview.who ? "all" : "doubt");   // gefragt wird nur, wer den Filter betreibt
    return load(false);
  }
  if (id) {   // ein Punkt auf der Übersicht oder ein Verweis
    history.replaceState(null, "", "#mails");
    if (!kind || kind === "doubt") select("all");
    await pick(Number(id));
    if (!mails.length) await load(false);
    return;
  }
  if (!kind) {
    const [last, text, id, who] = fresh && Array.isArray(history.state?.mails) ? history.state.mails : [];
    fresh = false;
    if (last in EMPTY && who === state.overview.who && !$("search").value) {   // neu geladen
      $("search").value = text;
      select(last);
      if (text) before = last;
      await load(false);
      if (id && last !== "doubt" && !$("sniffed")) await pick(id);
      return bare();
    }
    select($("search").value.trim() ? "all" : chosen().some(isOpen) ? "open" : "all");
    await load(false);
    if (mails.length && !narrow() && !$("sniffed")) pick(mails[0].id);
  } else if (stamp !== now()) {
    await load(false, !entering);
  }
}

function select(next) {
  if (kind !== next) asked = "";
  if (next === "doubt" && kind !== next) {   // dort steht die Frage schon in der Liste
    mails = [];
    picked = null;
    if (!$("sniffed")) {
      uncover();
      $("detail").classList.remove("shown");
      $("detail").replaceChildren();
    }
  } else if (kind === "doubt" && kind !== next && !$("sniffed")) drawStart();
  kind = next;
  for (const button of $("kinds").children) button.setAttribute("aria-pressed", button.dataset.kind === kind);
  $("search").hidden = kind === "doubt";
  $("sniff").hidden = Boolean(state.overview.who);
  const wait = state.overview.ham_days;
  $("kind-help").textContent = kind === "spam" && !state.overview.active ? tone("Etwas Gutes dabei? Sag „Erwünscht“, dann merkt Dieter es sich. Im Probelauf bleibt alles liegen.", "Etwas Erwünschtes dabei? „Erwünscht“ wählen, der Filter lernt daraus. Im Probelauf bleibt alles liegen.") :
    kind === "spam" ? tone("Etwas Gutes dabei? „Erwünscht“ holt es zurück in den Posteingang, und Dieter merkt es sich.", "Etwas Erwünschtes dabei? „Erwünscht“ holt es zurück in den Posteingang.") :
    kind !== "ham" && kind !== "all" ? "" : sentences(sealed() ? tone("Spam durchgerutscht? Im Mailprogramm in den Spamordner ziehen, Dieter lernt daraus. Deine erwünschten Mails stehen hier ohne Absender und Betreff, damit niemand mitliest.",
      "Spam im Posteingang? Im Mailprogramm in den Spamordner ziehen, der Filter lernt daraus. Deine erwünschten Mails stehen hier ohne Absender und Betreff, damit niemand mitliest.") : tone("Spam durchgerutscht? Drück bei der Mail auf „Spam“ oder zieh sie im Mailprogramm in den Spamordner.", "Spam im Posteingang? Bei der Mail „Spam“ wählen oder sie im Mailprogramm in den Spamordner ziehen."),
      wait && !sealed() && tone("Bleibt sie gelesen liegen, hält Dieter sie nach {0} für erwünscht.", "Bleibt sie gelesen liegen, lernt der Filter sie nach {0} als erwünscht.", plural(wait, "Tag", "Tagen")));
  $("kind-help").hidden = true;   // kommt mit der Liste
  drawDoubts();
}

/** Der Reiter für Zweifel an Gelerntem erscheint nur, wenn es welche gibt. */
export function drawDoubts() {
  const count = state.account ? 0 : doubts ? doubts.length : state.overview.doubts;   // Gelerntes gehört zu keinem Postfach
  $("kind-doubt").hidden = !count && kind !== "doubt";
  $("count-doubt").textContent = count ? number.format(count) : "";
  $("doubt-help").hidden = kind !== "doubt" || !count || !doubts;
}

/** Was schon entschieden und nur noch nicht umsortiert ist, wartet auf niemanden mehr. */
export function drawOpen() {
  const count = chosen().filter(dot => isOpen(dot) && !deciding.has(dot.id)).length;
  $("count-open").textContent = count ? number.format(count) : "";
}

/** Statt der Liste. Bliebe der Satz des vorigen Reiters stehen, hieße es unter „Zweifel“, dass nichts wartet. */
function blank(text) {
  $("list").hidden = $("kind-help").hidden = $("more").hidden = $("end").hidden = true;
  $("empty").hidden = false;
  $("empty").textContent = text;
}
function failed(error) {
  if (kind !== shown) {
    blank(t("Das ließ sich gerade nicht laden. Gleich kommt von selbst der nächste Versuch."));
    stamp = "";   // sonst hielte der nächste Abgleich die Liste für aktuell
  }
  complain(error);
}

$("kinds").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.kind === "doubt") { $("search").value = ""; before = null; }
  if (before !== null) before = button.dataset.kind;   // bei einer Suche mit Absicht gewählt
  select(button.dataset.kind);
  load(false);
});
let typing = 0;
$("search").addEventListener("input", () => {
  clearTimeout(typing);
  const text = $("search").value.trim();
  if (text && before === null) {   // wer eine Mail vermisst, sucht sie überall
    before = kind;
    select("all");
  } else if (!text && before !== null) {
    select(before);
    before = null;
  }
  typing = setTimeout(() => load(false), 200);
});
$("more").addEventListener("click", () => load(true));

async function load(more, quiet = false) {
  if (quiet && $("list").classList.contains("loading")) return;   // was gerade geholt wird, ist frisch genug
  const mine = ++round, then = now();
  if (!quiet) $("list").classList.add("loading");
  if (kind !== shown) setTimeout(() => { if (mine === round && kind !== shown && $("list").classList.contains("loading")) blank(t("Wird geladen …")); }, 250);   // meist ist die Antwort schneller
  if (kind === "doubt") return loadDoubts(mine, then);
  doubts = null;
  if (!more && !quiet) $("end").hidden = true;
  const query = new URLSearchParams({ kind, text: $("search").value.trim(), account: state.account });
  if (more && mails.length) query.set("before", mails[mails.length - 1].id);
  try {
    const found = await api("mails?" + query);
    if (mine !== round) return;
    stamp = then;
    if (quiet && mails.length > PAGE) return;   // wer weiter unten liest, behält seine Liste
    $("more").hidden = found.length < PAGE;
    const left = kind === "open" ? found.filter(mail => !deciding.has(mail.id)) : found;
    mails = more ? mails.concat(left) : left;
    shown = kind;
    $("more").textContent = t("Ältere anzeigen, {0} stehen schon da", number.format(mails.length));
    $("end").hidden = !more || found.length === PAGE;
    drawList();
    remember();
  } catch (error) {
    if (mine === round) failed(error);
  } finally {
    if (mine === round) $("list").classList.remove("loading");
  }
}

async function loadDoubts(mine, then) {
  const first = kind !== shown;
  try {
    const found = (await api("doubts")).filter(doubt => !settling.has(doubt.key));
    if (mine !== round) return;
    stamp = then;
    doubts = found;
    shown = kind;
    $("more").hidden = $("end").hidden = true;
    if (asked && !doubts.some(doubt => doubt.key === asked)) close();   // anderswo beantwortet
    drawDoubtList();
    if (first && !asked && doubts.length && !narrow() && !$("sniffed")) ask(doubts[0]);
  } catch (error) {
    if (mine === round) failed(error);
  } finally {
    if (mine === round) $("list").classList.remove("loading");
  }
}

const drawDot = label => el("i", { className: "dot " + label, role: "img", "aria-label": NAMES[label] });

function drawDoubtList() {
  drawDoubts();
  const rows = doubts.map(doubt => el("li", { className: "mail doubt" + (doubt.key === asked ? " picked" : ""), "data-id": doubt.key },
    el("button", { className: "open-mail", type: "button", on: { click: () => ask(doubt) } },
      drawDot(doubt.label),
      el("span", { className: "title", textContent: doubt.subject || t("(ohne Betreff)") }),
      el("span", { className: "at", textContent: doubt.ts ? shortDay.format(new Date(doubt.ts * 1000)) : "" }),
      el("span", { className: "from", textContent: doubt.sender || t("ohne Absender") }),
      el("span", { className: "note", textContent: doubt.label === "spam" ? t("gelernt als Spam") : t("gelernt als erwünscht") })),
    el("div", { className: "quick" }, ...answers(doubt))));
  if (!keepFocus($("list"), () => $("list").replaceChildren(...rows))) $("kind-doubt").focus();
  $("list").hidden = !doubts.length;
  $("empty").hidden = doubts.length > 0;
  $("empty").textContent = EMPTY.doubt;
}

const answers = doubt => [[t("Spam"), true], [t("Erwünscht"), false]].map(([text, spam]) => el("button", {
  className: "verdict", type: "button", textContent: text, on: { click: event => single(event) && settle(doubt, spam) },
}));

/** Einen Zweifel öffnen, um nachzulesen, worum es in der Mail geht */
function ask(doubt) {
  asked = doubt.key;
  for (const row of $("list").querySelectorAll(".mail")) row.classList.toggle("picked", row.dataset.id === asked);
  const when = doubt.ts && new Date(doubt.ts * 1000), from = doubt.sender || t("ohne Absender");
  keepFocus($("detail"), () => open(
    el("button", { className: "plain close", type: "button", textContent: t("Schließen"), on: { click: close } }),
    el("h2", { textContent: doubt.subject || t("(ohne Betreff)") }),
    el("p", { className: "from", textContent: when ? `${from}, ${dayName(when, true)}` : from }),
    el("p", { className: "result", textContent: doubt.label === "spam" ? t("Gelernt als Spam. Dem Inhalt nach sieht sie eher erwünscht aus.") : t("Gelernt als erwünscht. Dem Inhalt nach sieht sie eher nach Spam aus.") }),
    el("div", { className: "choice" }, ...answers(doubt)),
    letter("doubts/" + doubt.key)));
}

/** Der zweite Klick eines Doppelklicks träfe schon die nächste Mail. */
let clicked = -1000;
function single(event) {
  const first = !event.detail || event.timeStamp - clicked > 350;   // die Tastatur meldet 0
  clicked = event.timeStamp;
  return first;
}

function settle(doubt, spam) {
  const position = doubts.findIndex(one => one.key === doubt.key);   // die Liste kann inzwischen neu geholt sein
  if (position < 0) return;
  doubts.splice(position, 1);
  settling.add(doubt.key);
  if (doubt.label !== (spam ? "spam" : "ham")) (spam ? chomp : spit)();
  if (asked === doubt.key) {   // erledigt, weiter mit der nächsten
    const next = doubts[Math.min(position, doubts.length - 1)];
    if (next) ask(next); else close();
  }
  drawDoubtList();
  queue = queue.then(async () => {
    try {
      const { result } = await api("doubts", { key: doubt.key, spam });
      toast(result === "kept" ? t("Gut, das bleibt so. Der Filter fragt nicht wieder.") : result === "learned" ? t("Umgelernt. Die Mail liegt, wo sie lag.") : RESULTS[result][Number(spam)]);
    } catch (error) {
      if (doubts && error.status !== 404) { doubts.splice(position, 0, doubt); drawDoubtList(); }   // 404: anderswo schon beantwortet
      complain(error);
    }
    settling.delete(doubt.key);
    await refresh().catch(complain);
  });
}

function note(mail) {
  const truth = mail.fixed || mail.truth;
  if (truth && truth !== mail.label) return truth === "spam" ? t("war Spam") : t("war erwünscht");
  return mail.reason === "gelernt" ? score.format(mail.score) : BRIEF[mail.reason] || mail.reason;
}

/** Das eigene Postfach, in das niemand sonst sehen soll */
const sealed = () => Boolean(state.overview.who) && state.overview.accounts.some(a => a.private);
/** Bei einem Postfach, das jemand anderem gehört, stehen erwünschte Mails ohne Absender und Betreff im Protokoll. */
export const title = mail => !mail.hushed ? mail.subject || t("(ohne Betreff)") : kindOf(mail) === "unsure" ? t("Unsichere Mail, ohne Angaben") : kindOf(mail) === "spam" ? t("Spam, ohne Angaben") :
  state.overview.who ? tone("Deine Post, Dieter hat nichts notiert", "Erwünschte Mail") : tone("Post, die Dieter nichts angeht", "Erwünschte Mail");

/** Wird es eng, kürzt sich der Name und nicht die Domain: An ihr sieht man, ob eine Mail echt ist. */
function parted(sender) {
  const at = sender.lastIndexOf("@");
  return at > 0 && !sender.includes(" ") ? [el("span", { className: at < 4 ? "short" : "", textContent: sender.slice(0, at) }), el("span", { textContent: sender.slice(at) })] : [el("span", { textContent: sender })];
}

/** Eine Zeile, auch für die Übersicht. dated: Datum statt Uhrzeit, wenn darüber kein Tag steht */
export function mailRow(mail, { dated = false, buttons = false } = {}) {
  const date = new Date(mail.ts * 1000), here = location.hash.startsWith("#mails");
  const row = el("li", { className: "mail" + (here && mail.id === picked ? " picked" : "") },
    el("button", { className: "open-mail", type: "button", on: { click: () => here ? pick(mail.id) : location.hash = "mails/" + mail.id } },
      drawDot(kindOf(mail)),
      el("span", { className: "title", textContent: title(mail) }),
      el("span", { className: "at", textContent: dated && !isToday(date) ? shortDay.format(date) : clock.format(date) }),
      el("span", { className: "from" }, ...parted(mail.sender)),
      el("span", { className: "note", textContent: note(mail) })),
    buttons && !mail.hushed ? el("div", { className: "quick" }, ...verdictButtons(mail)) : null);
  row.dataset.id = mail.id;
  return row;
}

function drawList() {
  if (kind !== shown) return;   // die Liste ist noch unterwegs
  if (kind === "doubt") return doubts && drawDoubtList();
  const sparse = kind === "open" || kind === "wrong";
  const rows = [];
  let day = "";
  for (const mail of mails) {
    const name = dayName(new Date(mail.ts * 1000));
    if (!sparse && name !== day) rows.push(el("li", { className: "day", textContent: day = name }));
    rows.push(mailRow(mail, { dated: sparse, buttons: kind === "open" }));
  }
  if (!keepFocus($("list"), () => $("list").replaceChildren(...rows))) $("kinds").querySelector("[aria-pressed=true]")?.focus();
  $("list").hidden = !mails.length;
  $("empty").hidden = mails.length > 0;
  const foreign = !state.overview.who && state.overview.accounts.find(a => a.name === state.account)?.private;
  $("empty").textContent = foreign ? tone("Dieses Postfach gehört jemand anderem. Dieter schweigt wie eine Dose.", "Dieses Postfach gehört jemand anderem. Du siehst davon nur Zahlen.") :
    $("search").value.trim() ? kind !== "all" ? t("In dieser Auswahl ist nichts dabei. Unter „Alle“ wird überall gesucht.") :
      sealed() ? t("Nichts gefunden. Deine erwünschten Mails lassen sich hier nicht suchen, sie stehen ohne Absender und Betreff da. Ist die Mail auch nicht im Posteingang, sieh im Spamordner nach: Auch dein Anbieter sortiert vor.") : state.account ? t("Nichts gefunden in „{0}“. Stell oben auf „alle“, dann wird in jedem Postfach gesucht.", state.account) : sentences(tone("Nichts gefunden. So eine Mail hatte Dieter in den letzten {0} Tagen nicht auf dem Teller.", "Nichts gefunden. So eine Mail hat der Filter in den letzten {0} Tagen nicht beurteilt.", DAYS), t("Probier ein Stück der Adresse, oder sieh im Spamordner nach: Auch dein Anbieter sortiert vor.")) : EMPTY[kind];
  $("kind-help").hidden = !mails.length || !$("kind-help").textContent;
}

// --- Entscheiden ---

function verdictButtons(mail) {
  const truth = mail.fixed || mail.truth;
  return [[t("Spam"), true], [t("Erwünscht"), false]].map(([text, spam]) => el("button", {
    className: "verdict", type: "button", textContent: text, "aria-label": mail.subject ? `${text}: ${mail.subject}` : text, "aria-pressed": String(truth === (spam ? "spam" : "ham")),
    on: { click: event => single(event) && decide(mail, spam) },
  }));
}

const GOOD = t("Taste e für „erwünscht“").match(/ (\S) /)[1].toLowerCase();   // in jeder Sprache ein anderer Anfangsbuchstabe
const RESULTS = {
  moved: [tone("Ausgespuckt: liegt jetzt im Posteingang. Gemerkt.", "Liegt jetzt im Posteingang. Der Filter lernt daraus."),
    tone("Mampf. Liegt jetzt im Spamordner. Gemerkt.", "Liegt jetzt im Spamordner. Der Filter lernt daraus.")],
  there: [t("Bleibt im Posteingang. Der Filter lernt daraus."), t("Bleibt im Spamordner. Der Filter lernt daraus.")],
  gone: [t("Als erwünscht vermerkt. Die Mail liegt weder im Posteingang noch im Spamordner."),
    t("Als Spam vermerkt. Die Mail liegt weder im Posteingang noch im Spamordner.")],
};

let queue = Promise.resolve();   // eine Korrektur nach der anderen, warten muss dafür niemand
let commit = () => {};   // schickt die letzte per Taste getroffene Entscheidung ab, true nimmt sie zurück
addEventListener("pagehide", () => commit());

/** byKey: Eine Taste ist schnell aus Versehen gedrückt, deshalb lässt sie sich noch zurücknehmen, bevor irgendetwas passiert */
function decide(mail, spam, byKey = false) {
  const before = mail.fixed, position = mails.findIndex(m => m.id === mail.id), wanted = spam ? "spam" : "ham";
  if (before === wanted) return;
  const set = value => {
    for (const one of [mail, known.get(mail.id), mails.find(m => m.id === mail.id)]) if (one) one.fixed = value;
  };
  set(wanted);
  deciding.set(mail.id, wanted);
  drawOpen();
  commit();
  const taken = byKey ? new Promise(done => { const timer = setTimeout(done, 4500); commit = (back = false) => { clearTimeout(timer); done(back); }; }) : false;
  toast(serious ? t("Wird umsortiert …") : spam ? t("Happs …") : t("Wird ausgespuckt …"), false, byKey ? { label: t("Rückgängig"), run: () => commit(true) } : null);
  (spam ? chomp : spit)();
  let next = null;
  if (kind === "open" && position >= 0) {   // erledigt, weiter mit der nächsten
    mails.splice(position, 1);
    next = mails[Math.min(position, mails.length - 1)] || null;
  }
  const waiting = document.querySelector(`#waiting [data-id="${mail.id}"]`);
  if (waiting) keepFocus($("waiting"), () => { waiting.hidden = true; });   // verschwindet mit dem nächsten Abgleich, falls es klappt
  drawList();
  if (next && picked === mail.id) pick(next.id); else redraw(mail.id);
  const revert = () => {
    set(before);
    if (kind === "open" && position >= 0 && !mails.some(m => m.id === mail.id)) mails.splice(position, 0, mail);
    if (waiting) waiting.hidden = false;
    drawList();
  };
  queue = queue.then(async () => {
    if (await taken) {
      revert();
      toast(t("Zurückgenommen, nichts ist passiert."));
      pick(mail.id);
    } else try {
      const { result } = await api("mails/" + mail.id, { spam });
      toast(RESULTS[result][Number(spam)]);
    } catch (error) {
      revert();
      complain(error);
      redraw(mail.id);
    }
    if (deciding.get(mail.id) === wanted) deciding.delete(mail.id);
    await refresh().catch(complain);
  });
}

// --- Begründung ---

/** Kurz für die Liste */
const BRIEF = {
  "Sperrliste": t("Sperrliste"), "Freigabeliste": t("Freigabeliste"), "bekannter Kontakt": t("bekannter Kontakt"), "bekannter Absender": t("bekannter Absender"),
  "bekannt, aber verdächtig": t("bekannt, aber verdächtig"),
  "bekannter Spam-Absender": t("bekannter Spam-Absender"), "zurückgeholt": t("zurückgeholt"), "nachträglich": t("nachträglich erkannt"),
  "Doppelgänger": t("Doppelgänger"),
  "Mailflut": t("Mailflut"),
};
const REASONS = {
  "Doppelgänger": t("Vorsicht: Diese Domain sieht einer bekannten zum Verwechseln ähnlich, von ihr kam aber noch nie etwas. Prüf die Adresse Buchstabe für Buchstabe, bevor du antwortest, etwas öffnest oder überweist."),
  "Mailflut": t("Sie kam mitten in einer Flut von Mails unbekannter Absender. So lange gilt alles als unsicher, was von Fremden kommt."),
  "nachträglich": t("Nachträglich erkannt: Zuerst schien diese Mail unverdächtig, dann lernte der Filter Ähnliches als Spam."),
  "Sperrliste": t("Dieser Absender steht auf deiner Sperrliste."),
  "Freigabeliste": t("Dieser Absender steht auf deiner Freigabeliste."),
  "bekannter Kontakt": t("Du hast dieser Adresse schon geschrieben, deshalb bleibt ihre Post im Posteingang."),
  "bekannter Absender": t("Von diesem Absender kam schon Erwünschtes und noch nie Spam, und er ist nachweislich echt."),
  "bekannt, aber verdächtig": t("Der Absender ist bekannt, der Inhalt sieht aber nach Spam aus."),
  "bekannter Spam-Absender": t("Von diesem Absender kam schon mehrfach Spam und noch nie etwas Erwünschtes."),
  "zurückgeholt": t("Du hast diese Mail aus dem Spamordner zurückgeholt. Der Filter lässt sie seitdem in Ruhe."),
};
const SHARED = {   // was mehrere Postfächer teilen, ist für jemanden mit eigenem Zugang nicht „dein“
  "Sperrliste": t("Dieser Absender ist für alle Postfächer gesperrt. Passt das für dich nicht, sag der Person Bescheid, die den Filter betreibt."),
  "Freigabeliste": t("Dieser Absender ist für alle Postfächer freigegeben. Passt das für dich nicht, sag der Person Bescheid, die den Filter betreibt."),
  "bekannter Kontakt": t("Diese Adresse ist ein bekannter Kontakt, deshalb bleibt ihre Post im Posteingang."),
};

function result(mail) {
  const where = {
    "Probelauf": mail.label === "spam" ? t("hätte der Filter in den Spamordner gelegt") : t("bleibt im Posteingang"),
    "verschoben": t("kam in den Spamordner"), "behalten": t("blieb im Posteingang"), "beiseitegelegt": t("kam in den Ordner für Unsicheres"),
    "einsortiert": t("kam in den Ordner für Newsletter"),
    "zurückgelegt": t("kam zuerst in den Ordner für Unsicheres und dann doch in den Posteingang"),
    "andere Maschine": t("entschieden hat das die andere Maschine"), "war schon weg": t("war beim Verschieben schon weg"),
    "nicht verschiebbar": t("der Mailserver hat das Verschieben abgelehnt"),
    "Probe": mail.label === "spam" ? t("käme in den Spamordner") : t("bliebe im Posteingang"),
  }[mail.action] || mail.action;
  return t("Wert {0}, {1}: {2}.", score.format(mail.score), NAMES[mail.label], where);
}

async function pick(id) {
  picked = id;
  remember();
  for (const row of $("list").querySelectorAll(".mail")) row.classList.toggle("picked", Number(row.dataset.id) === id);
  try {
    if (!known.has(id)) {
      const mail = await api("mails/" + id);
      known.set(id, { ...mail, fixed: deciding.get(id) || mail.fixed });
    }
    if (picked === id && !location.hash.startsWith("#mails")) picked = null;   // inzwischen ist jemand weitergegangen
    redraw(id);
  } catch (error) {
    complain(error);
  }
}

/** Ist die Begründung noch unterwegs, zeichnet pick() sie, sobald sie da ist. */
function redraw(id) {
  if (picked === id && known.has(id)) keepFocus($("detail"), () => drawDetail(known.get(id)));
}

function close() {
  const last = picked || asked;
  picked = null;
  asked = "";
  uncover();
  remember();
  if (kind !== "doubt") drawStart();
  else {
    $("detail").classList.remove("shown");
    $("detail").replaceChildren();
  }
  drawList();
  (last ? $("list").querySelector(`[data-id="${last}"] .open-mail`) : $("sniff"))?.focus({ preventScroll: true });
}

function drawStart() {
  $("detail").classList.remove("shown");
  $("detail").replaceChildren(el("p", { className: "help", textContent:
    t("Wähle eine Mail, dann steht hier, warum der Filter so entschieden hat. Mit den Pfeiltasten geht es durch die Liste, S heißt Spam, E heißt erwünscht. Pfeil rechts führt in die Begründung.") }));
}

function senderLists(mail) {
  if (state.overview.who) return mail.sender ? el("p", { className: "help", textContent: t("Einen Absender dauerhaft sperren oder freigeben kann nur, wer den Filter betreibt: Das gilt für alle Postfächer.") }) : null;
  const address = mail.sender.toLowerCase(), { allow, block } = state.settings.general;
  if (/^[^\s@]+(@[^\s@]*)?…$/.test(address)) return el("p", { className: "help", textContent: t("Diese Adresse ist zu lang für einen Klick auf Sperren oder Freigeben. Trag die Domain in den Einstellungen unter „Absender“ ein.") });
  if (!/^[^\s@]+@[^\s@…]+$/.test(address)) return null;
  const put = (list, text) => el("button", { className: "plain", type: "button", textContent: text, on: { click: event => once(event.target, async () => {
    try {
      await api(`mails/${mail.id}/sender`, { list });
      state.settings = await api("settings");
      toast(!list ? t("{0} steht auf keiner Liste mehr.", address) : list === "block" ? t("{0} landet künftig immer im Spamordner.", address) : t("{0} bleibt künftig immer im Posteingang.", address));
    } catch (error) {
      complain(error);
    }
    redraw(mail.id);
  }) } });
  if (block.includes(address)) return el("p", { className: "sender-lists" }, t("Absender ist gesperrt."), " ", put("", t("Aufheben")), put("allow", t("Stattdessen freigeben")));
  if (allow.includes(address)) return el("p", { className: "sender-lists" }, t("Absender ist freigegeben."), " ", put("", t("Aufheben")), put("block", t("Stattdessen sperren")));
  return el("p", { className: "sender-lists" }, put("block", t("Absender sperren")), put("allow", t("Absender freigeben")));
}

function drawDetail(mail) {
  const date = new Date(mail.ts * 1000), day = dayName(date, true), truth = mail.fixed || mail.truth;
  const parts = [
    el("button", { className: "plain close", type: "button", textContent: t("Schließen"), on: { click: close } }),
    el("h2", { textContent: title(mail) }),
    el("p", { className: "from", textContent: t("{0}, {1} {2}, Postfach {3}", mail.hushed ? t("Absender und Betreff stehen nicht im Protokoll") : mail.sender || t("ohne Absender"), day, clock.format(date), mail.account) }),
    el("p", { className: "result", textContent: sentences(mail.reason === "gelernt" ? result(mail) : state.overview.who && SHARED[mail.reason] || REASONS[mail.reason] || mail.reason, truth && truth !== mail.label && t("Inzwischen steht fest: {0}.", NAMES[truth])) }),
    el("div", { className: "choice" }, ...verdictButtons(mail)),
    el("p", { className: "help", textContent: t("Spam kommt in den Spamordner, Erwünschtes in den Posteingang. Beides lernt der Filter.") }),
    mail.hushed && sealed() ? el("p", { className: "help", textContent: t("Dass Absender und Betreff fehlen, ist Absicht: Wer den Filter betreibt, soll deine Post nicht lesen können. An der Uhrzeit findest du die Mail im Mailprogramm wieder, dort kannst du sie in den richtigen Ordner ziehen.") }) : null,
    !mail.hushed && letter("mails/" + mail.id), senderLists(mail), ...ingredients(mail),
  ];
  open(...parts.filter(Boolean));
}

function open(...parts) {
  const box = $("detail"), covered = narrow() && !box.contains(document.activeElement);
  box.replaceChildren(...parts);
  box.classList.add("shown");
  box.scrollTop = 0;
  cover(close);
  if (covered) box.querySelector(".close").focus({ preventScroll: true });   // die Liste liegt jetzt darunter
}

// --- Der Text der Mail ---

const letters = new Map();   // Weg -> Text oder die Anfrage danach, nur solange die Seite offen ist
const unfolded = new Set();

/** Nur Text: Bilder lädt hier niemand nach, und Links lassen sich nicht anklicken. Der Server holt ihn aus dem Postfach, das dauert einen Moment. */
function letter(path) {
  const box = el("section", { className: "wording", "aria-live": "off" });
  const found = letters.get(path);
  if (found && !(found instanceof Promise)) drawLetter(box, path, found); else fetchLetter(box, path);
  return box;
}

async function fetchLetter(box, path) {
  const head = el("h3", { textContent: t("Text der Mail") });
  box.replaceChildren(head, el("p", { className: "help", textContent: t("Wird aus dem Postfach geholt …") }));
  await new Promise(done => setTimeout(done, 200));   // wer mit den Pfeiltasten vorbeiläuft, holt nichts
  if (!box.isConnected) return;
  try {
    if (!letters.has(path)) letters.set(path, api(`${path}/text`));
    const found = await letters.get(path);
    letters.set(path, found);
    drawLetter(box, path, found);
  } catch (error) {
    letters.delete(path);
    box.replaceChildren(head, el("p", { className: "help", textContent: error.message }),
      el("button", { className: "plain", type: "button", textContent: t("Noch einmal versuchen"), on: { click: () => { box.tabIndex = -1; box.focus(); fetchLetter(box, path); } } }));
  }
}

function drawLetter(box, path, { here, text, cut, links, files, words }) {
  const parts = [el("h3", { textContent: t("Text der Mail") })], help = textContent => parts.push(el("p", { className: "help", textContent }));
  if (text) {
    const body = el("div", { className: "wording-text", dir: "auto", textContent: text });
    const end = cut && el("p", { className: "help", textContent: t("Weiter liest der Filter nicht. Die ganze Mail zeigt dein Mailprogramm.") });
    const more = el("button", { className: "plain", type: "button", on: { click: () => { if (!unfolded.delete(path)) unfolded.add(path); fold(); } } });
    const fold = () => {
      const all = unfolded.has(path);
      body.classList.toggle("folded", !all);
      more.textContent = all ? t("Weniger anzeigen") : t("Mehr anzeigen");
      more.setAttribute("aria-expanded", all);
      if (end) end.hidden = !all;
    };
    fold();
    new ResizeObserver(() => { if (!unfolded.has(path)) more.hidden = body.scrollHeight <= body.clientHeight + 4 && !cut; body.classList.toggle("whole", more.hidden); }).observe(body);
    parts.push(body, ...end ? [end] : [], more);
  } else if (here) help(t("In dieser Mail steht kein Text, höchstens Bilder oder Anhänge."));
  else if (words.length) {
    help(t("Die Mail liegt nicht mehr dort, wo der Filter nachsehen kann. Diese Wörter hat er sich aus ihr gemerkt:"));
    parts.push(el("p", { className: "wording-list", textContent: words.join(", ") }));
  } else help(t("Die Mail liegt nicht mehr dort, wo der Filter nachsehen kann. Ihr Text lässt sich deshalb nicht zeigen."));
  if (files.length) help(t("Anhänge: {0}", files.join(", ")));
  if (links.length) help(t("Links führen zu: {0}", links.length > 8 ? t("{0} und {1} weiteren", links.slice(0, 8).join(", "), number.format(links.length - 8)) : links.join(", ")));
  box.replaceChildren(...parts);
}

function ingredients(mail) {
  const parts = [];
  if (mail.clues.length) {
    parts.push(el("h3", { textContent: tone("Zutaten", "Was den Ausschlag gab") }),
      el("div", { className: "ends" }, el("span", { textContent: tone("schmeckt nach echter Post", "spricht für erwünscht") }), el("span", { textContent: tone("schmeckt nach Spam", "spricht für Spam") })));
    const shown = mail.clues.slice(0, 12), rest = mail.clues.slice(12);
    parts.push(...shown.map(clue));
    if (rest.length) parts.push(el("details", {}, el("summary", { textContent: serious ? plural(rest.length, "weiteres Merkmal", "weitere Merkmale") : plural(rest.length, "weitere Zutat", "weitere Zutaten") }), ...rest.map(clue)));
  }
  return parts;
}

function clue([text, p]) {
  const bar = el("i", { className: p < .5 ? "ham" : "spam" });
  bar.style.width = Math.abs(p - .5) * 100 + "%";
  return el("div", { className: "clue" },
    el("div", { className: "what" }, el("span", { textContent: text }), el("span", { textContent: Math.abs(p - .5) > .3 ? t("stark") : Math.abs(p - .5) > .12 ? t("mittel") : t("schwach") })),
    el("div", { className: "scale" }, bar));
}

// --- Eine Mail einwerfen und nur beurteilen lassen ---

const LARGEST = 200000;   // mehr sieht sich der Filter von keiner Mail an

function drawSniff() {
  picked = null;
  drawList();
  const source = el("textarea", { rows: 8, spellcheck: false, placeholder: t("Quelltext der Mail mit allen Kopfzeilen"), "aria-label": t("Quelltext der Mail mit allen Kopfzeilen") });
  const file = el("input", { type: "file", accept: ".eml,.emlx,message/rfc822", hidden: true, on: { change: () => {
    const [chosen] = file.files;
    file.value = "";   // dieselbe Datei darf gleich noch einmal
    if (chosen) sniff(chosen);
  } } });
  const button = el("button", { id: "sniff-go", className: "solid", type: "submit", textContent: tone("Schnuppern", "Prüfen"), "data-busy": tone("Schnupper, schnupper …", "Wird geprüft …") });
  open(
    el("button", { className: "plain close", type: "button", textContent: t("Schließen"), on: { click: close } }),
    el("h2", { textContent: tone("Riechprobe", "Mail prüfen") }),
    el("p", { className: "help", textContent: tone("Halt Dieter eine Mail unter die Nase und hör dir das Urteil an. Behalten oder gelernt wird davon nichts.",
      "Der Filter beurteilt eine Mail und nennt seine Gründe. Sie wird weder gespeichert noch gelernt.") }),
    el("form", { className: "sniffing", on: { submit: event => { event.preventDefault(); if (source.value.trim()) sniff(new Blob([source.value])); else source.focus(); } } }, source,
      el("div", { className: "actions" }, button, el("button", { className: "plain", type: "button", textContent: t("Datei auswählen"), on: { click: () => file.click() } }), file)),
    el("p", { className: "help dragging", textContent: t("Eine .eml-Datei lässt sich auch einfach auf diese Seite ziehen.") }),
    el("div", { id: "sniffed" }));
  if (!narrow()) source.focus({ preventScroll: true });
}

let sniffing = 0;   // nur die Antwort auf die letzte Mail zählt

async function sniff(blob) {
  const mine = ++sniffing;
  const account = state.account || state.overview.accounts[0]?.name;
  if (!account) return toast(t("Dafür braucht es erst ein Postfach."), true);
  $("toast").hidden = true;   // ein früherer Fehlversuch
  try {
    const mail = { ...await busy($("sniff-go"), () => api("sniff?" + new URLSearchParams({ account }), blob.slice(0, LARGEST))), action: "Probe" };
    if (!$("sniffed") || mine !== sniffing) return;   // inzwischen etwas anderes geöffnet
    $("sniffed").replaceChildren(
      el("h3", { textContent: { spam: tone("Igitt, Dosenfleisch!", "Spam"), unsure: tone("Hm. Riecht komisch.", "Unsicher"), ham: tone("Duftet nach echter Post.", "Erwünscht") }[mail.label] }),
      el("p", { className: "from", textContent: t("{0} von {1}, Postfach {2}", mail.subject || t("(ohne Betreff)"), mail.sender || t("ohne Absender"), mail.account) }),
      el("p", { className: "result", textContent: mail.reason === "gelernt" ? result(mail) : state.overview.who && SHARED[mail.reason] || REASONS[mail.reason] || mail.reason }), ...ingredients(mail));
    $("detail").scrollTop = $("sniffed").offsetTop - 90;
  } catch (error) {
    if (mine !== sniffing) return;
    $("sniffed")?.replaceChildren();
    complain(error);
  }
}

$("sniff").addEventListener("click", drawSniff);
// Auch knapp daneben: Sonst öffnete der Browser die Datei und die Seite wäre weg.
const carried = event => !$("app").hidden && !$("view-mails").hidden && !state.overview.who && event.dataTransfer?.types.includes("Files");
addEventListener("dragover", event => { if (carried(event)) event.preventDefault(); });
addEventListener("drop", event => {
  if (!carried(event)) return;
  event.preventDefault();
  const [file] = event.dataTransfer.files;
  if (!file) return;
  drawSniff();
  sniff(file);
});

addEventListener("keydown", event => {
  if ($("app").hidden || $("view-mails").hidden || $("confirm").open || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === "Escape") {
    if (event.target.matches("input, textarea")) event.target.blur();
    else if (picked || asked || $("sniffed")) close();
    return;
  }
  if (event.target.matches("input, select, textarea")) return;
  if (kind === "doubt" && doubts && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
    const at = doubts.findIndex(doubt => doubt.key === asked), next = doubts[at < 0 ? 0 : at + (event.key === "ArrowDown" ? 1 : -1)];
    if (!next) return;
    event.preventDefault();
    ask(next);
    const row = $("list").querySelector(`[data-id="${next.key}"]`);
    row.scrollIntoView({ block: "nearest" });
    return row.querySelector(".open-mail").focus({ preventScroll: true });
  }
  const position = mails.findIndex(m => m.id === picked), inside = $("detail").contains(document.activeElement);
  if (event.key === "ArrowRight" && picked && !inside) {
    event.preventDefault();
    $("detail").querySelector(".choice .verdict")?.focus();
  } else if (event.key === "ArrowLeft" && picked && inside) {
    event.preventDefault();
    $("list").querySelector(`[data-id="${picked}"] .open-mail`)?.focus();
  } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    const next = mails[position < 0 ? 0 : position + (event.key === "ArrowDown" ? 1 : -1)];
    if (!next) return;
    event.preventDefault();
    pick(next.id);
    const row = $("list").querySelector(`[data-id="${next.id}"]`);
    row.scrollIntoView({ block: "nearest" });
    row.querySelector(".open-mail").focus({ preventScroll: true });
  } else if (picked && known.has(picked) && !event.repeat && ["s", "e", GOOD].includes(event.key.toLowerCase())) {   // gehalten träfe sie auch die nächsten
    decide(mails[position] || known.get(picked), event.key.toLowerCase() === "s", true);
  } else if (event.key === "/") {
    event.preventDefault();
    $("search").focus();
  }
});
