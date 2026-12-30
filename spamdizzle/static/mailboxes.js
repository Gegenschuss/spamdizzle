// Postfächer: anlegen, prüfen, ändern, entfernen

import { $, api, ask, bare, busy, complain, cover, el, fill, handy, once, plural, refresh, sentences, state, t, toast, tone, uncover } from "./core.js";
import { health } from "./overview.js";

let editing = null;   // Bezeichnung des geöffneten Postfachs, "" für ein neues
let found = null;     // was die letzte Prüfung ergab
let handed = null;    // ein gerade erzeugtes Passwort, das nur dieses eine Mal zu sehen ist

export function resetMailboxes() {
  editing = found = handed = null;
}

/** Beim Öffnen frisch vom Filter: Ein anderes Gerät kann inzwischen etwas geändert haben. */
export async function openMailboxes() {
  try {
    state.settings = await api("settings");
  } catch (error) {
    complain(error);
  }
  if (location.hash.startsWith("#postfaecher")) drawMailboxes(true);   // sonst ist inzwischen jemand weitergegangen
}

export function drawMailboxes(entering) {
  const wanted = location.hash.split("/")[1];
  if (entering && wanted) {
    history.replaceState(null, "", "#postfaecher");
    turn(wanted === "neu" && !byName("neu") ? "" : decodeURIComponent(wanted));
  } else if (entering && editing === null) {
    if (state.settings.moving.accounts.length) open(state.settings.moving.accounts[0].name);
    else if (state.settings.accounts.length) drawHint();
    else open("");
  } else if (entering) cover(back, "#postfaecher");   // war offen geblieben
  drawList();
  if (entering) bare();
}

const byName = name => state.settings.accounts.find(a => a.name === name);
const packed = name => state.settings.moving.accounts.find(a => a.name === name);   // vom Umzug mitgebracht, ohne Passwort

function drawList() {
  const status = new Map(state.overview.accounts.map(a => [a.name, a]));
  fill($("accounts"), ...state.settings.accounts.map(account => {
    const now = status.get(account.name), { bad, text } = now ? health(now) : { text: t("Wird gerade verbunden.") };
    const toggle = el("button", { className: "switch", type: "button", role: "switch", "aria-checked": String(account.active),
      "aria-label": t("{0} mitfiltern", account.name), on: { click: () => save({ name: account.name, active: !account.active }, toggle) } });
    return el("li", { className: (bad ? "bad" : "") + (editing === account.name ? " picked" : ""), "data-id": account.name },
      el("button", { className: "open-account", type: "button", on: { click: () => turn(account.name) } },
        el("strong", { textContent: account.name }), el("span", { textContent: t("{0} auf {1}", account.user, account.host) }), el("p", { textContent: text })),
      el("div", { className: "switch-box" }, toggle, el("span", { textContent: account.active ? t("filtert mit") : tone("nur schnuppern", "nur Probelauf") })));
  }), ...state.settings.moving.accounts.map(account => el("li", { className: "bad" + (editing === account.name ? " picked" : ""), "data-id": account.name },
    el("button", { className: "open-account", type: "button", on: { click: () => turn(account.name) } },
      el("strong", { textContent: account.name }), el("span", { textContent: t("{0} auf {1}", account.user, account.host) }),
      el("p", { textContent: t("Mitgebracht vom Umzug, es fehlt noch das Passwort.") })))));
  $("accounts").hidden = !$("accounts").children.length;
}

function drawHint() {
  $("editor").classList.remove("shown");
  $("editor").replaceChildren(el("p", { className: "help", textContent:
    t("Wähle ein Postfach, um Zugang und Ordner zu ändern, Newsletter beiseitezulegen, den Wochenbericht zu bestellen oder jemandem einen eigenen Zugang zu geben. Mit dem Schalter bleibt es im Probelauf, auch wenn der Filter aktiv ist.") }));
}

$("add").addEventListener("click", () => turn(""));

let ordered = "";     // ob und in welcher Sprache der Wochenbericht bestellt war, als das Formular aufging
let typed = false;   // steht im Formular etwas, das noch nicht gespeichert ist?
/** Ein anderes Postfach aufschlagen. Was im offenen Formular steht, geht nicht stillschweigend verloren. */
async function turn(name) {
  if (typed && editing !== null) {
    if (name === editing) { $("editor").classList.add("shown"); return cover(back, "#postfaecher"); }
    if (!await sure()) return;
  }
  open(name);
}
const sure = () => ask(t("Änderungen verwerfen?"), editing ? t("Was du bei {0} eingetragen hast, ist noch nicht gespeichert.", editing) : t("Das neue Postfach ist noch nicht gespeichert."), t("Verwerfen"), true);
/** Der Zurück-Knopf des Telefons */
async function back() {
  if (typed && !await sure()) cover(back, "#postfaecher"); else close();
}

function close() {
  const last = editing;
  editing = handed = null;
  typed = false;
  uncover();
  drawHint();
  drawList();
  (rowOf(last) || $("add")).focus({ preventScroll: true });
}
const rowOf = name => [...$("accounts").children].find(row => row.dataset.id === name)?.querySelector(".open-account");

function open(name) {
  if (name !== editing) handed = null;
  editing = name && !byName(name) && !packed(name) ? null : name;
  found = null;
  if (editing === null) return close();
  drawEditor();
  drawList();
  if (byName(editing)) look();   // die Ordner zum Auswählen, mit den gespeicherten Zugangsdaten
}

// --- Anbieter, bei denen der Server nicht imap.DOMAIN heißt oder das gewohnte Passwort nicht genügt ---

const PROVIDERS = [
  ["Gmail", "imap.gmail.com", "app", /^(gmail|googlemail)\.com$/],
  ["iCloud", "imap.mail.me.com", "app", /^(icloud|me|mac)\.com$/],
  ["Yahoo", "imap.mail.yahoo.com", "app", /^(yahoo\.(?!co\.jp)|(ymail|rocketmail)\.com$)/],
  ["AOL", "imap.aol.com", "app", /^aol\./],
  ["GMX", "imap.gmx.net", "allow", /^gmx\.(de|net|at|ch)$/],
  ["GMX", "imap.gmx.com", "allow", /^gmx\.(com|us|co\.uk|fr|es)$/],
  ["WEB.DE", "imap.web.de", "allow", /^web\.de$/],
  ["Telekom", "secureimap.t-online.de", "own", /^(t-online|magenta)\.de$/],
  ["Microsoft", "outlook.office365.com", "closed", /^(outlook|hotmail|live|msn)\.(com?\.)?[a-z]{2,3}$/],
  ["freenet", "mx.freenet.de", "", /^freenet\.de$/],
  ["Posteo", "posteo.de", "", /^posteo\./],
];

function serverOf(address) {
  const domain = address.trim().toLowerCase().split("@")[1];
  if (!domain?.includes(".")) return "";
  return PROVIDERS.find(p => p[3].test(domain))?.[1] || "imap." + domain;   // stimmt bei vielen Anbietern
}

/** Ein Vorschlag für die Bezeichnung: anna@studio.example wird "anna", info@studio.example wird "studio" */
function nameFor(address) {
  const [local, domain = ""] = address.trim().toLowerCase().split("@").map(part => part.replace(/[^\p{L}\p{N}._+-]/gu, "").replace(/^[^\p{L}\p{N}]+/u, ""));
  const host = domain.includes(".") ? domain.split(".").slice(0, -1).sort((a, b) => b.length - a.length)[0] : "";
  const general = /^(info|mail|e?-?mail|post|office|admin|team|kontakt|contact|contacto|contato|hallo|hello|hola|bonjour|ola|ich|me)$/.test(local);
  const free = [general && host, local, host, local && host && `${local} ${host}`].find(name => name && !byName(name) && !packed(name)) || "";
  return free.slice(0, 40);
}

/** Was es bei diesem Server mit dem Passwort auf sich hat -> [Hinweis, geht es gar nicht?] */
function passwordHint(host) {
  const server = host.trim().toLowerCase(), closed = /(^|\.)(office365|outlook|office)\.com$/.test(server);
  const [name, , kind] = PROVIDERS.find(p => p[1] === server) || [];
  if (closed) return [t("Bei Microsoft können sich Programme nicht mehr mit einem Passwort anmelden. Dieses Postfach lässt sich deshalb leider nicht einrichten."), true];
  if (kind === "app") return [t("{0} nimmt hier nur ein App-Passwort, nicht das gewohnte. Du legst es in deinem Konto unter „Sicherheit“ an.", name)];
  if (kind === "allow") return [t("Bei {0} musst du den Zugang erst erlauben: in den E-Mail-Einstellungen unter „POP3/IMAP Abruf“.", name)];
  if (kind === "own") return [t("Die Telekom verlangt hier ein eigenes „Passwort für E-Mail-Programme“. Du legst es in deinem Telekom-Konto an.")];
  return [t("Manche Anbieter verlangen ein eigenes App-Passwort")];
}

function drawPasswordHint(form) {
  const place = $("password-hint"), [text, bad] = passwordHint(form.elements.host.value);
  if (!place || place.textContent === text) return;
  place.textContent = text;
  place.classList.toggle("bad", Boolean(bad));
}

// --- Das Formular ---

const field = (label, input, help) => el("label", { className: "field" }, el("span", { textContent: label }), input,
  help ? el("small", { textContent: help }) : null);
const text = (name, value, more = {}) => el("input", { name, value, type: "text", autocomplete: "off", spellcheck: false, ...more });
const options = (name, value, list) => el("select", { name }, ...list.map(([key, label]) =>
  el("option", { value: key, textContent: label, selected: key === value })));

function drawEditor() {
  const old = byName(editing), moved = !old && packed(editing), a = old || moved || { name: "", host: "", user: "", port: 993, security: "ssl", spam_folder: "auto", sent_folder: "auto",
    ham_folders: ["auto"], addresses: [], auth_server: "", active: true, private: false };
  const known = old || moved, aside = a.maybe_folder || t("Vielleicht Spam"), news = a.news_folder || "Newsletter";
  const extras = [
    field(t("Weitere eigene Adressen"), text("addresses", a.addresses.join(", ")), t("Aliasse, durch Komma getrennt. Für sie gelten strengere Regeln, weil Spam gern in deinem Namen kommt.")),
    el("div", { id: "auth" }),
    el("label", { className: "line whose" }, el("input", { type: "checkbox", name: "maybe_folder", value: aside, checked: Boolean(a.maybe_folder) }), el("span", { textContent: t("Unsicheres beiseitelegen") }),
      el("small", { textContent: tone("Riecht eine Mail komisch und stammt von Unbekannten, legt Dieter sie in den Ordner „{0}“ statt in den Posteingang. Im Test kam so nur noch halb so viel Spam dorthin. Sieh aber ab und zu hinein: Etwa jede siebte Mail darin war erwünscht.",
        "Unsichere Mails von unbekannten Absendern kommen in den Ordner „{0}“ statt in den Posteingang. Im Test kam so nur noch halb so viel Spam dorthin. Sieh aber regelmäßig hinein: Etwa jede siebte Mail darin war erwünscht.", aside) })),
    el("label", { className: "line whose" }, el("input", { type: "checkbox", name: "news_folder", value: news, checked: Boolean(a.news_folder) }), el("span", { textContent: t("Newsletter in einen eigenen Ordner") }),
      el("small", { textContent: tone("Werbung, die du bestellt hast, trägt Dieter in den Ordner „{0}“. Rechnungen, Termine und Codes bleiben im Posteingang, Post von deinen Kontakten auch. Liegt etwas falsch, zieh es hinüber: Dann weiß Dieter für diesen Absender Bescheid.",
        "Erwünschte Werbung und Rundbriefe kommen in den Ordner „{0}“. Rechnungen, Termine und Codes bleiben im Posteingang, Post von deinen Kontakten auch. Liegt etwas falsch, zieh es hinüber, dann gilt das künftig für diesen Absender.", news) })),
    el("label", { className: "line whose" }, el("input", { type: "checkbox", name: "report", value: a.report || document.documentElement.lang, checked: Boolean(a.report) }), el("span", { textContent: t("Wochenbericht") }),
      el("small", { textContent: tone("Montags legt Dieter eine kurze Mail in dieses Postfach: was verputzt wurde und was nur knapp auf dem Teller gelandet ist. Nur, solange auch wirklich aussortiert wird.",
        "Montags liegt eine kurze Mail in diesem Postfach: Zahlen der Woche und die knappsten Urteile. Nur, solange der Filter aktiv ist.") }))];
  const form = el("form", { id: "account-form", on: { submit: submit, input: changed } },
    el("button", { className: "plain close", type: "button", textContent: t("Schließen"), on: { click: close } }),
    el("h2", { tabIndex: -1, textContent: a.name || t("Neues Postfach") }),
    old ? el("div", { id: "look" }) : null,
    field(t("Benutzer"), text("user", a.user, { required: true, autocomplete: "off" }), t("Meist die Mailadresse")),
    field(t("Passwort"), el("input", { name: "password", type: "password", autocomplete: "new-password", required: !old,
      placeholder: old ? (old.command ? t("kommt aus einem Befehl") : t("gespeichert")) : "" }), old ? t("Leer lassen, um es zu behalten") : null),
    old ? null : el("small", { id: "password-hint", role: "status" }),
    moved ? null : field(t("Bezeichnung"), text("name", a.name, { required: true, maxLength: 40 }), old ? null : t("Kurz, etwa „studio“. Sie lässt sich auch später ändern.")),
    field(t("Server"), text("host", a.host, { required: true, placeholder: "imap.example.de" })),
    el("div", { className: "pair" },
      field(t("Verschlüsselung"), options("security", a.security, [["ssl", "SSL/TLS"], ["starttls", "STARTTLS"]])),
      field(t("Port"), el("input", { name: "port", type: "number", min: 1, max: 65535, value: a.port, required: true }))),
    old ? null : el("div", { id: "look" }),
    el("div", { id: "folders" }),
    el("label", { className: "line whose" }, el("input", { type: "checkbox", name: "private", checked: a.private }), el("span", { textContent: t("Gehört jemand anderem") }),
      el("small", { textContent: tone("Dann schaut Dieter weg, und du siehst von diesem Postfach nur Zahlen. Absender und Betreff erwünschter Mails kommen in kein Protokoll, vorhandene werden dort gelöscht.",
        "Du siehst von diesem Postfach dann nur Zahlen. Absender und Betreff erwünschter Mails kommen in kein Protokoll, vorhandene werden dort gelöscht.") })),
    // Beim ersten Mal reicht, was oben steht. Der Rest steht zugeklappt darunter.
    ...known ? extras : [el("details", {}, el("summary", { textContent: t("Mehr einstellen, geht auch später") }), ...extras)],
    el("div", { id: "access" }),
    el("div", { id: "save-trouble", role: "alert" }),
    el("div", { className: "actions" },
      el("button", { className: "solid", id: "account-save", textContent: old ? t("Speichern") : t("Prüfen und speichern"), "data-busy": t("Wird geprüft …") }),
      a.name ? el("button", { className: "plain", type: "button", textContent: moved ? t("Nicht übernehmen") : t("Postfach entfernen"), on: { click: remove } }) : null));
  const covered = innerWidth <= 900 && !$("editor").contains(document.activeElement);
  $("editor").replaceChildren(form);
  typed = false;
  ordered = a.report || "";
  $("editor").classList.add("shown");
  cover(back, "#postfaecher");
  $("editor").scrollTop = 0;
  if (covered) form.querySelector(".close").focus({ preventScroll: true });   // die Liste liegt jetzt darunter
  drawFolders(a);
  drawAuth(a);
  drawAccess();
  drawPasswordHint(form);
  if (!old) form.elements[moved ? "password" : "user"].focus({ preventScroll: true });
}

function changed(event) {
  const form = event.currentTarget, at = form.elements;
  typed = true;
  if (event.target === at.security) at.port.value = at.security.value === "ssl" ? 993 : 143;
  if (event.target === at.user && !byName(editing) && !at.host.dataset.touched) {
    at.host.value = serverOf(at.user.value);
  }
  if (event.target === at.user && !editing && !at.name.dataset.touched) at.name.value = nameFor(at.user.value);
  if (event.target === at.name) at.name.dataset.touched = "1";
  if (event.target === at.host) at.host.dataset.touched = "1";
  if (event.target === at.host || event.target === at.user) drawPasswordHint(form);
}

function drawFolders(a) {
  if (!found) return $("folders").replaceChildren();
  const auto = name => name ? t("automatisch ({0})", name) : t("automatisch");
  // Was eingestellt ist, bleibt wählbar, auch wenn es in einer Freigabe liegt und hier nicht aufgezählt wird.
  const all = set => [...new Set([...found.folders, ...set.filter(f => f !== "auto")])];
  const select = (name, label, value, now) => field(label, options(name, value, [["auto", auto(value === "auto" ? now : "")], ...all([value]).map(f => [f, f])]));
  const free = all(a.ham_folders).filter(f => a.ham_folders.includes(f) || ![found.spam, found.sent, found.maybe, found.news, found.archive, "INBOX"].includes(f));
  $("folders").replaceChildren(
    select("spam_folder", t("Spamordner"), a.spam_folder, found.spam),
    select("sent_folder", t("Gesendet"), a.sent_folder, found.sent),
    el("fieldset", {}, el("legend", { textContent: t("Ordner, in denen nur Erwünschtes liegt") }),
      el("small", { textContent: t("Daraus lernt der Filter, was du behalten willst. Der Posteingang zählt ohnehin.") }),
      el("div", { className: "checks" }, ...[["auto", found.archive ? t("Archiv, automatisch erkannt ({0})", found.archive) : t("Archiv")],
        ...free.map(f => [f, f])].map(([value, label]) => el("label", {},
        el("input", { type: "checkbox", name: "ham_folders", value, checked: a.ham_folders.includes(value) }), label)))));
}

function drawAuth(a) {
  const typed = $("account-form").elements.auth_server?.value;   // schon während der Prüfung eingetippt
  $("auth").replaceChildren(field(t("Prüfender Server"), text("auth_server", typed ?? a.auth_server),
    found?.auth && !a.auth_server ? undefined : t("Nur eintragen, wenn die Prüfung ihn empfiehlt. Damit erkennt der Filter gefälschte Absender.")),
  found?.auth && !a.auth_server ? el("p", { className: "offer" }, t("Empfohlen: {0}", found.auth), " ", el("button", { className: "plain", type: "button",
    textContent: t("Übernehmen"), on: { click: () => { $("account-form").elements.auth_server.value = found.auth; } } })) : "");
}

/** Ein eigener Zugang zeigt nur dieses Postfach. Sein Passwort erscheint ein einziges Mal. */
function drawAccess() {
  const account = byName(editing), password = account?.access && handed;
  if (!account) return $("access").replaceChildren();
  const give = (on, text) => el("button", { className: "plain", type: "button", textContent: text, on: { click: async () => {
    if (account.access && !await ask(on ? t("Neues Passwort erzeugen?") : t("Zugang entziehen?"), sentences(t("Wer mit dem bisherigen Passwort für {0} angemeldet ist, wird abgemeldet.", account.name),
      on && account.private && t("Absender und Betreff von Spam und unsicheren Mails werden dabei aus dem Protokoll gelöscht, denn du kennst dann ein Passwort, mit dem man sie lesen könnte."), !on && account.private && t("Absender und Betreff von Spam und unsicheren Mails werden dann aus dem Protokoll gelöscht, denn ohne eigenen Zugang darf sie niemand sehen. Ist nur das Passwort vergessen, reicht „Neues Passwort“.")),
      on ? t("Erzeugen") : t("Entziehen"))) return;
    try {
      const { password: fresh, ...settings } = await api("accounts/access", { name: account.name, on });
      state.settings = settings;
      if (editing !== account.name) return;
      handed = fresh;
      drawAccess();
      $("access").querySelector("button").focus({ preventScroll: true });
    } catch (error) {
      complain(error);
    }
  } } });
  $("access").replaceChildren(el("div", { className: "access" }, el("strong", { textContent: t("Eigener Zugang") }),
    password ? el("div", { className: "pass-on" }, el("p", { textContent: sentences(t("Das Passwort steht nur jetzt hier, also gleich weitergeben."),
      /^(localhost|127\..*|\[?::1\]?)$/.test(location.hostname) && t("Die Adresse gilt so nur auf dieser Maschine. Setz die ein, unter der andere Geräte sie erreichen.")) }),
    ...handy([t("Dein Spamfilter: {0}", location.origin), t("Passwort: {0}", password), t("Du siehst dort nur dein eigenes Postfach. Ändere unter „Einstellungen“ gleich das Passwort.")].join("\n"), 5, t("Zum Weitergeben"), t("Kopieren"), false)) :
      el("p", { textContent: account.access ? t("Eingerichtet. Wer sich damit anmeldet, sieht nur dieses Postfach.") :
        t("Mit einem eigenen Passwort sieht, wem das Postfach gehört, nur dieses eine und kann den Filter dort korrigieren.") }),
    account.access ? give(true, t("Neues Passwort")) : give(true, t("Zugang anlegen")), account.access ? give(false, t("Zugang entziehen")) : ""));
}

function drawLook(message, bad) {
  const line = (good, text) => el("li", { className: good ? "good" : "weak", textContent: text });
  const again = bad && editing ? el("button", { className: "plain", type: "button", textContent: t("Noch einmal prüfen"), on: { click: look } }) : "";
  $("look").replaceChildren(!found ? el("div", { className: bad ? "look bad" : "look" }, el("p", { textContent: message }), again) :
    el("ul", { className: "look" },
      found.problem ? line(false, found.problem) : null,
      ...(found.material || []).map(([n, label, folder]) => line(n > 0, label === "spam" ? t("{0} zum Lernen als Spam in {1}", plural(n, "Mail", "Mails"), folder) : t("{0} zum Lernen als erwünscht in {1}", plural(n, "Mail", "Mails"), folder))),
      found.problem ? null : line(found.marks, found.marks ? t("Zwei Maschinen können sich absprechen") : t("Der Server speichert keine Markierungen, jede Maschine arbeitet für sich")),
      found.news && !found.marks ? line(false, t("Ohne Markierungen bleiben auch Newsletter im Posteingang")) : null,
      found.maybe && !found.marks ? line(false, t("Ohne Markierungen bleibt auch Unsicheres im Posteingang")) : null,
      found.problem ? null : line(found.move, found.move ? t("Mails lassen sich in einem Schritt verschieben") : t("Verschieben geht nur als Kopieren und Löschen"))));
}

/** Was beim Speichern schiefging, steht direkt über dem Knopf. Weiter oben sähe es niemand. */
function trouble(message = "") {
  $("save-trouble")?.replaceChildren(message ? el("p", { className: "look bad", textContent: message }) : "");
  if (message) $("account-save")?.scrollIntoView({ block: "nearest" });
}

function values(form) {
  const at = form.elements, [, server, port] = at.host.value.trim().match(/^(?:[a-z]+:\/\/)?([^/:\s]+)(?::(\d+))?(?:\/.*)?$/i) || [];
  if (server) at.host.value = server;   // auch aus einer eingefügten Webadresse oder mit angehängtem Port
  if (port) at.port.value = port;
  const data = { name: editing || at.name.value.trim(), user: at.user.value.trim(), host: at.host.value.trim(),
    port: Number(at.port.value), security: at.security.value, private: at.private.checked, report: at.report.checked ? at.report.value : "", maybe_folder: at.maybe_folder.checked ? at.maybe_folder.value : "",
    news_folder: at.news_folder.checked ? at.news_folder.value : "",
    addresses: at.addresses.value.split(",").map(s => s.trim()).filter(Boolean) };
  if (byName(editing) && at.name.value.trim() !== editing) data.rename = at.name.value.trim();
  if (at.password.value) data.password = at.password.value;
  if (at.auth_server) data.auth_server = at.auth_server.value.trim();
  if (at.spam_folder) {
    Object.assign(data, { spam_folder: at.spam_folder.value, sent_folder: at.sent_folder.value,
      ham_folders: [...form.querySelectorAll("[name=ham_folders]:checked")].map(box => box.value) });
  }
  return data;
}

async function look() {
  const name = editing;
  drawLook(t("Verbindung wird geprüft …"));
  try {
    const result = await api("accounts/check", { name });
    if (editing !== name) return;
    found = result;
    drawLook();
    drawFolders(byName(name));
    drawAuth(byName(name));
  } catch (error) {
    if (editing === name && error.status !== 401) drawLook(error.message, true);
  }
}

async function submit(event) {
  event.preventDefault();
  const form = event.currentTarget, before = editing, fresh = !byName(editing), access = byName(editing)?.access, data = { ...values(form), new: fresh }, name = data.rename || data.name;
  if (!fresh && data.report === ordered) delete data.report;   // den bestellt auch, wer den eigenen Zugang hat, vielleicht gerade eben
  trouble();
  if (byName(before)?.private && !data.private && !await ask(t("Absender und Betreff zeigen?"), sentences(t("Dann siehst du, von wem neue Mails in {0} kommen und worum es geht, und kannst sie lesen.", data.name),
    access && t("Absender und Betreff der bisherigen Mails werden vorher gelöscht."), t("Wem das Postfach gehört, sollte davon wissen.")), t("Zeigen"))) return;
  try {
    await busy($("account-save"), async () => {
      if (fresh && !found) {   // erst ansehen, was da ist: vielleicht muss ein Ordner ausgewählt werden
        const result = await api("accounts/check", data);
        if (result.problem) {
          found = result;
          drawLook();
          drawFolders(packed(editing) || { spam_folder: "auto", sent_folder: "auto", ham_folders: ["auto"] });
          throw new Error(t("Bitte die Ordner auswählen und noch einmal speichern."));
        }
      }
      state.settings = await api("accounts", data);
    });
    toast(!fresh ? access && !byName(name).access ? t("Gespeichert. Der eigene Zugang gilt nicht mehr, denn das Postfach ist jetzt ein anderes.") : t("Gespeichert.") : tone("Der Tisch ist gedeckt. Der Filter lernt jetzt aus deinen Ordnern.", "Postfach eingerichtet. Der Filter lernt jetzt aus deinen Ordnern."));
    if (data.rename && state.account === before) state.account = name;   // die Ansicht bleibt bei diesem Postfach
    await refresh();
    if (editing === before) {
      const shown = $("editor").classList.contains("shown");
      open(name);
      if (fresh) scrollTo(0, 0);   // oben steht, was gefunden wurde
      if (shown) (fresh ? $("editor").querySelector("h2") : $("account-save"))?.focus({ preventScroll: true });
    } else drawList();   // inzwischen ein anderes geöffnet: dort nichts wegnehmen
  } catch (error) {
    if (error.status === 401 || editing !== before) return complain(error);
    if (!fresh || !found?.problem) return trouble(error.message);
    complain(error);
    $("look").scrollIntoView({ block: "nearest" });   // darunter stehen die Ordner zum Auswählen
  }
}

const save = (data, button) => once(button, async () => {
  try {
    state.settings = await api("accounts", data);
    await refresh();
    toast(data.active ? state.overview.active ? t("{0} filtert jetzt mit.", data.name) : t("{0} filtert mit, sobald der Filter aktiv ist.", data.name) :
      tone("{0}: Dieter schnuppert nur, dort bleibt alles liegen.", "{0} bleibt im Probelauf.", data.name));
  } catch (error) {
    complain(error);
  }
  drawList();
});

async function remove() {
  const name = editing;
  if (!await ask(t("{0} entfernen?", name), t("Der Filter lässt das Postfach dann in Ruhe. Mails und Gelerntes bleiben, das gespeicherte Passwort wird gelöscht."), t("Entfernen"), true)) return;
  try {
    state.settings = await api("accounts/delete", { name });
    toast(t("{0} ist entfernt.", name));
    close();
    await refresh();
  } catch (error) {
    complain(error);
  }
}
