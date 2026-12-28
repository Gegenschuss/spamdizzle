// Einstellungen

import { $, ago, api, ask, busy, complain, el, number, plural, precise, refresh, sentences, serious, state, t, toast, tone } from "./core.js";

const NUMBERS = {
  times: [
    ["ham_days", t("Gelesenes gilt als erwünscht nach"), t("Tagen"), t("Was du gelesen im Posteingang liegen lässt, lernt der Filter dann als erwünscht.")],
    ["confirm_days", t("Aussortiertes gilt als Spam nach"), t("Tagen"), t("Holst du bis dahin nichts zurück, lernt der Filter aus seinen eigenen Treffern.")],
    ["max_age_days", t("Nur Mails anfassen, die höchstens"), t("Tage alt sind"), t("Ältere und gelesene bleiben, wo sie sind.")],
  ],
  technical: [
    ["min_trained", t("Filtern erst ab"), t("gelernten Mails je Sorte"), t("Mit weniger wird der Filter unzuverlässig.")],
    ["learn_max", t("Lernen aus den neuesten"), t("Mails je Ordner"), ""],
    ["learn_interval", t("Neu lernen alle"), t("Sekunden"), ""],
    ["check_interval", t("Sicherheitshalber nachsehen alle"), t("Sekunden"), t("Neue Post meldet der Server sofort, das hier fängt nur Aussetzer ab.")],
  ],
};

const COLORS = serious ? [["", t("Königsblau"), "#1c2b63"], ["#1f5a43", t("Tannengrün")], ["#0f5563", t("Petrol")], ["#6a1f35", t("Bordeaux")], ["#4b2a66", t("Aubergine")], ["#37414f", t("Schiefer")],
  ["#7a3d1a", t("Kupfer")]] : [["", t("Frühstücks\u00adfleisch"), "#ffb1bd"], ["#a9cf6a", t("Erbseneintopf")], ["#8fc1d9", t("Ölsardine")], ["#c3a6ea", t("Blaukraut")], ["#ffb066", t("Kürbissuppe")], ["#f0cf4a", t("Senfgurke")],
  ["#cfc8bf", t("Haferschleim")]];
const LANGUAGES = [["auto", t("wie der Browser")], ["de", "Deutsch"], ["en", "English"], ["es", "Español"], ["fr", "Français"], ["pt", "Português"]];
const THEMES = [["auto", t("wie das Gerät")], ["light", t("immer hell")], ["dark", t("immer dunkel")]];

/** Beim Öffnen frisch vom Filter: Ein anderes Gerät kann inzwischen etwas geändert haben. */
export async function openSettings() {
  try {
    state.settings = await api("settings");
  } catch (error) {
    complain(error);
  }
  if (!state.overview.who && $("general").firstChild && Object.keys(changes()).length) return paint();   // noch nicht gespeichert, also nicht wegwerfen
  drawSettings();
}

/** Beim Verlassen: Eine nur ausprobierte Farbe soll nicht aussehen wie eine gespeicherte. */
export const undress = () => dress("/farbe.css");
function dress(href) {
  if ($("paint").getAttribute("href") !== href) $("paint").href = href;
}

function drawSettings() {
  if (state.overview.who) {
    drawSecret();
    return drawWeekly();
  }
  const g = state.settings.general;
  const count = ([key, before, after, help]) => el("label", { className: "line" }, el("span", { textContent: before }),
    el("input", { type: "number", name: key, value: g[key], min: 1, required: true }), el("span", { textContent: after }),
    help ? el("small", { textContent: help }) : null);
  const slider = (key, label, min, max, low, high) => el("label", { className: "slider" }, el("span", { textContent: label }),
    el("b", {}), el("input", { type: "range", name: key, min, max, step: .01, value: g[key] }), el("small", { className: "ends", "aria-hidden": "true" }, el("span", { textContent: low }), el("span", { textContent: high })));
  const list = (key, label, help) => el("label", { className: "field" }, el("span", { textContent: label }),
    el("textarea", { name: key, rows: Math.min(12, Math.max(4, g[key].length + 1)), spellcheck: false, value: g[key].join("\n") }), el("small", { textContent: help }));
  $("general").replaceChildren(
    el("section", { className: "group" }, el("h2", { tabIndex: -1, textContent: tone("Appetit", "Strenge") }), serious ? null : el("p", { id: "diet", className: "help" }),
      slider("spam_threshold", t("In den Spamordner ab"), Math.min(.7, g.spam_threshold), 1, tone("frisst mehr", "strenger"), tone("frisst vorsichtiger", "vorsichtiger")), el("p", { id: "effect", className: "effect" }),
      slider("unsure_threshold", t("Unsicher ab"), .5, .95, t("fragt öfter"), t("fragt seltener")), el("p", { className: "effect", id: "effect-unsure" })),
    el("section", { className: "group" }, el("h2", { tabIndex: -1, textContent: t("Absender") }),
      el("div", { className: "pair" }, list("block", t("Sperrliste: immer aussortieren"), t("Eine Adresse oder Domain je Zeile. firma.example gilt auch für mail.firma.example. Einzelne Absender sperrst du am schnellsten unter Mails, bei der Begründung.")),
        list("allow", t("Freigabeliste: nie aussortieren"), t("Gilt nur, solange der Absender nicht nachweislich gefälscht ist.")))),
    el("section", { className: "group" }, el("h2", { tabIndex: -1, textContent: tone("Haltbarkeit", "Fristen") }), ...NUMBERS.times.map(count)),
    drawAlert(g),
    el("section", { className: "group" }, el("h2", { tabIndex: -1, textContent: t("Aussehen") }),
      el("label", { className: "line" }, el("input", { type: "checkbox", name: "serious", checked: g.serious }), el("span", { textContent: t("Serious Mode") }),
        el("small", { textContent: tone("Ohne Dieter, ohne Witze, ohne Schinken. Für Vorgesetzte und Bildschirmfotos.", "Schlichte Oberfläche. Ausgeschaltet wird es bunt: mit Maskottchen, Witzen, Medaillen und einem Spiel.") })),
      serious ? null : el("p", { className: "help" }, t("Neue Frisur, neuer Hut?"), " ", el("a", { href: "#umkleide", textContent: t("Dieter umziehen") })),
      serious ? null : el("label", { className: "line" }, el("input", { type: "checkbox", name: "game", checked: g.game }), el("span", { textContent: t("Dosenrausch, das Spiel im Bauch") }),
        el("small", { textContent: t("Ausgeschaltet hängt kein Schild mehr an der Dose, und niemand wird verschluckt. Spielstände bleiben gespeichert.") })),
      drawColors(g),
      el("label", { className: "line" }, el("span", { textContent: t("Sprache") }), el("select", { name: "language" }, ...LANGUAGES.map(([value, label]) =>
        el("option", { value, textContent: label, selected: g.language === value })))),
      el("div", { className: "themes", role: "radiogroup", "aria-labelledby": "themes-name" }, el("span", { id: "themes-name", textContent: t("Hell oder dunkel") }), ...THEMES.map(([value, label]) =>
        el("label", {}, el("input", { type: "radio", name: "theme", value, checked: g.theme === value }), label)))),
    el("section", { className: "group" }, el("h2", { tabIndex: -1, textContent: t("Impressum") }),
      el("label", { className: "field" }, el("textarea", { name: "imprint", rows: 4, value: g.imprint, "aria-label": t("Impressum"), placeholder: t("Name\nAnschrift\nMailadresse") }),
        el("small", {}, t("Nur nötig, wenn andere diese Seite erreichen und sie geschäftsmäßig betrieben wird. Es steht dann ohne Anmeldung hier:"), " ",
          el("a", { href: "/impressum", textContent: t("Impressum") })))),
    el("details", { className: "group" }, el("summary", { textContent: tone("Für Küchenchefs", "Für Fortgeschrittene") }), ...NUMBERS.technical.map(count)),
    el("div", { className: "save", hidden: true }, el("button", { className: "solid", textContent: t("Speichern"), "data-busy": t("Wird gespeichert …") }),
      el("button", { className: "plain", type: "button", textContent: t("Verwerfen"), on: { click: drawSettings } })));
  drawSecret();
  $("weekly").hidden = true;
  $("about").textContent = t("Version {0}. Erreichbar unter {1}, Konfiguration in {2}.", state.overview.version, state.settings.address, state.settings.file);
  drawBooks();
  // Regler runden. Als geändert gilt nur, was danach anders dasteht.
  for (const input of $("general").querySelectorAll("[name]")) input.dataset.start = valueOf(input);
  effect();
  paint();
}

function drawSecret() {
  const { who } = state.overview, password = (id, label, complete) => el("label", { className: "field" }, el("span", { textContent: label }),
    el("input", { id, type: "password", autocomplete: complete, required: true, minLength: id === "secret-new" ? 8 : undefined }));
  $("secret").replaceChildren(el("h2", { textContent: tone("Dosenöffner", "Passwort dieser Oberfläche") }),
    who ? el("p", { className: "help", textContent: t("Dein Zugang zu {0}. Er zeigt nur dieses Postfach. Das Passwort deines Mailkontos bleibt, wie es ist.", who) + " " + t("Nimm keins, das du anderswo benutzt: Wer den Filter betreibt, kann es in der Konfiguration lesen.") }) :
    serious ? "" : el("p", { className: "help", textContent: t("Das Passwort dieser Oberfläche.") }),
    el("input", { type: "text", autocomplete: "username", value: "spamdizzle", hidden: true }),   // für Passwortverwalter
    el("div", { className: "pair" }, password("secret-old", t("Bisheriges"), "current-password"), password("secret-new", t("Neues, mindestens 8 Zeichen"), "new-password")),
    el("button", { className: "verdict", textContent: t("Passwort ändern") }));
}

/** Mit eigenem Zugang gibt es das Formular fürs Postfach nicht, den Wochenbericht aber schon. */
function drawWeekly() {
  const box = el("input", { type: "checkbox", checked: Boolean(state.settings.report), on: { change: async () => {
    try {
      state.settings = await api("report", { report: box.checked ? document.documentElement.lang : "" });
      toast(box.checked ? t("Bestellt. Der erste Bericht kommt gleich oder am nächsten Montag.") : t("Es kommt kein Bericht mehr."));
    } catch (error) {
      box.checked = !box.checked;
      complain(error);
    }
  } } });
  $("weekly").hidden = false;
  $("weekly").replaceChildren(el("h2", { textContent: t("Wochenbericht") }), el("label", { className: "line whose" }, box, el("span", { textContent: t("Montags in mein Postfach") }),
    el("small", { textContent: tone("Montags legt Dieter eine kurze Mail in dieses Postfach: was verputzt wurde und was nur knapp auf dem Teller gelandet ist. Nur, solange auch wirklich aussortiert wird.",
      "Montags liegt eine kurze Mail in diesem Postfach: Zahlen der Woche und die knappsten Urteile. Nur, solange der Filter aktiv ist.") })));
}

/** Wohin die Nachricht geht, wenn ein Postfach streikt. Gespeichert wird beides in einem Feld: Name eines Postfachs oder Adresse. */
function drawAlert(g) {
  const pushed = g.alert.includes("://"), result = el("input", { type: "hidden", name: "alert", value: g.alert }), all = state.settings.accounts;
  const names = all.filter(a => a.name === g.alert || all.length > 1 && !a.private && !a.access).map(a => a.name);   // ein einziges kann seinen eigenen Ausfall nicht melden
  if (g.alert && !pushed && !names.includes(g.alert)) names.push(g.alert);   // von Hand eingetragen und inzwischen weg: zeigen, sonst bliebe es unbemerkt so
  const where = el("select", {}, ...[["", tone("niemand, ich merke das schon", "keine Nachricht")], ...names.map(name => [name, t("Mail ins Postfach {0}", name)]), ["://", t("aufs Handy, über ntfy")]].map(([value, label]) =>
    el("option", { value, textContent: label, selected: pushed ? value === "://" : value === g.alert })));
  const address = el("input", { type: "text", inputMode: "url", spellcheck: false, autocomplete: "off", value: pushed ? g.alert : "", pattern: "https?://.+/.+", title: t("Eine Adresse mit https:// und dem Thema am Ende"), "aria-label": t("Adresse des Themas") });
  const field = el("label", { className: "field" }, el("span", { textContent: t("Adresse des Themas") }), address,
    el("small", { textContent: t("Installier die App ntfy und abonnier darin dasselbe Thema, also den Teil hinter dem letzten Schrägstrich. Wer ihn kennt, kann mitlesen, deshalb ist er lang und zufällig. Ein eigener ntfy-Server geht auch.") }));
  const proof = el("button", { type: "button", className: "plain", textContent: tone("Probealarm", "Probe schicken"), "data-busy": t("Läuft …"), on: { click: event => busy(event.target, async () => {
    if (!address.reportValidity()) return;
    try {
      toast(t("Die Probe ging an {0}.", (await api("alert", { alert: result.value })).to));
    } catch (error) {
      complain(error);
    }
  }) } });
  const update = () => {
    const online = where.value === "://";
    if (online && !address.value) address.value = "https://ntfy.sh/spamdizzle-" + Array.from(crypto.getRandomValues(new Uint8Array(12)), n => (n % 36).toString(36)).join("");
    field.hidden = !online;
    address.disabled = !online;
    address.required = online;
    result.value = online ? address.value.trim() : where.value;
    proof.hidden = !where.value;
  };
  where.addEventListener("input", update);
  address.addEventListener("input", update);
  update();
  return el("section", { className: "group" }, el("h2", { tabIndex: -1, textContent: tone("Wenn der Magen streikt", "Störungen") }),
    el("p", { className: "help", textContent: t("Ein Passwort ist abgelaufen, ein Server antwortet nicht: Geht ein Postfach länger als drei Stunden nicht, gibt es eine kurze Nachricht mit seinem Namen und dem Grund. Und eine, wenn es wieder läuft. Eine Mailbombe wird genauso gemeldet.") }),
    el("label", { className: "line" }, el("span", { textContent: t("Nachricht an") }), where), field, result, el("div", { className: "actions" }, proof));
}

// --- Farben: Der Server rechnet aus der gewählten einen ganzen Anstrich, hier wird nur probeweise umgeschaltet ---

function drawColors(g) {
  const own = g.color && !COLORS.some(([value]) => value === g.color);
  const dot = color => { const node = el("i"); node.style.background = color; return node; };
  const picker = el("input", { type: "color", value: g.color || COLORS[0][2], "aria-label": t("Eigene Farbe auswählen"), on: { input: () => {
    picker.previousElementSibling.checked = true;
    picker.previousElementSibling.value = picker.value;
  } } });
  return el("div", { className: "colors", role: "radiogroup", "aria-label": t("Farbe") }, ...COLORS.map(([value, label, shown]) =>
    el("label", { className: "color" }, el("input", { type: "radio", name: "color", value, checked: g.color === value }), dot(shown || value), label)),
    el("label", { className: "color" }, el("input", { type: "radio", name: "color", value: own ? g.color : picker.value, checked: own }), picker, tone("Selbst angerührt", "Eigene")));
}

function paint() {
  const { color, theme } = Object.fromEntries(new FormData($("general"))), now = state.settings.general;
  dress(color === now.color && theme === now.theme ? "/farbe.css" : "/farbe.css?" + new URLSearchParams({ color, theme }));
}

// --- Adressbücher ---

function drawBooks() {
  const packed = state.settings.moving.books.map(book => el("li", {}, el("strong", { textContent: book.name }),
    el("p", { textContent: t("{0}. Mitgebracht, es fehlt noch das Passwort.", book.user) }),
    el("div", { className: "actions" }, el("button", { className: "plain", type: "button", textContent: t("Eingeben"), on: { click: () => {
      const form = $("book-new");
      form.closest("details").open = true;
      form.elements.url.value = book.url;
      form.elements.user.value = book.user;
      form.elements.password.focus();
    } } }))));
  $("book-list").replaceChildren(...packed, ...state.settings.books.map(book => {
    const act = (path, done) => event => busy(event.target, async () => {
      try {
        state.settings = await api(path, { name: book.name });
        toast(done);
      } catch (error) {
        complain(error);
        state.settings = await api("settings").catch(() => state.settings);
      }
      drawBooks();
      refresh().catch(() => {});
    });
    return el("li", { className: book.problem ? "bad" : "" }, el("strong", { textContent: book.name }),
      el("p", { textContent: sentences(`${book.user}, ${plural(book.count, "Adresse", "Adressen")}.`,
        book.problem || (book.ok ? t("Zuletzt abgeglichen {0}.", ago(book.ok)) : t("Wird gerade zum ersten Mal abgeglichen."))) }),
      el("div", { className: "actions" },
        el("button", { className: "plain", type: "button", textContent: t("Abgleichen"), "data-busy": t("Läuft …"), on: { click: act("books/sync", t("Adressbuch abgeglichen.")) } }),
        el("button", { className: "plain", type: "button", textContent: t("Entfernen"), on: { click: async event => {
          const button = event.target;
          if (await ask(t("Adressbuch entfernen?"), t("Der Filter vergisst die Adressen aus {0}. Am Adressbuch selbst ändert sich nichts.", book.name), t("Entfernen"), true)) {
            act("books/delete", t("Adressbuch entfernt."))({ target: button });
          }
        } } })));
  }));
}
$("book-new").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.target, data = Object.fromEntries(new FormData(form));
  try {
    await busy(form.querySelector("button"), async () => { state.settings = await api("books", data); });
    form.reset();
    form.closest("details").open = false;
    drawBooks();
    const { count } = state.settings.books.at(-1);
    toast(serious ? t("Abonniert, {0} übernommen.", plural(count, "Adresse", "Adressen")) : t("{0} jetzt auf der Liste.", plural(count, "Stammgast steht", "Stammgäste stehen")));
    await refresh();
  } catch (error) {
    complain(error);
  }
});

// --- Umzug ---

$("restore").addEventListener("click", () => $("restore-file").click());
$("restore-file").addEventListener("change", async event => {
  const [file] = event.target.files, { learned } = state.overview;
  event.target.value = "";
  if (!file || !await ask(tone("Kiste auspacken?", "Umzugsdatei einspielen?"),
    t("Sie ersetzt, was hier gelernt ist: {0} Spam-Mails und {1} erwünschte. Postfächer von hier bleiben, mitgebrachte kommen dazu.", number.format(learned.spam), number.format(learned.ham)), tone("Auspacken", "Einspielen"))) return;
  try {
    const report = await busy($("restore"), () => api("restore", file));
    state.settings = report.settings;
    await refresh();
    drawSettings();
    toast(sentences(tone("Angekommen!", "Eingespielt."), t("Der Filter kennt jetzt {0} Spam-Mails und {1} erwünschte.", number.format(report.learned.spam), number.format(report.learned.ham)),
      report.missing.length && t("Bitte noch die Passwörter der Postfächer eingeben.")));
    const [next] = state.settings.moving.accounts;
    if (next) location.hash = "postfaecher/" + encodeURIComponent(next.name);
  } catch (error) {
    complain(error);
  }
});

const entries = text => text.split(/[\n,]/).map(s => s.trim().toLowerCase()).filter(Boolean);
const valueOf = input => input.type === "checkbox" ? String(input.checked) : input.type === "radio" ? input.checked && input.value : input.value;
const touched = input => valueOf(input) !== input.dataset.start;
const current = input => touched(input) ? Number(input.value) : state.settings.general[input.name];

function changes() {
  const out = {};
  for (const input of $("general").querySelectorAll("[name]")) {
    if (String(valueOf(input)) === input.dataset.start) continue;
    if (input.type === "radio") {
      if (input.checked) out[input.name] = input.value;
    } else if (["imprint", "alert"].includes(input.name)) {
      out[input.name] = input.value;
    } else if (input.matches("select")) {
      out[input.name] = input.value;
    } else if (input.matches("textarea")) {
      const [before, now] = [input.dataset.start, input.value].map(entries);   // verglichen wird mit dem, was hier stand
      out[input.name] = { add: now.filter(s => !before.includes(s)), remove: before.filter(s => !now.includes(s)) };
    } else {
      out[input.name] = input.type === "checkbox" ? input.checked : Number(input.value);
    }
  }
  return out;
}

/** Was hätte die neue Schwelle an der Post der letzten 30 Tage geändert? */
function effect() {
  const at = $("general").elements, spamFrom = current(at.spam_threshold), now = state.settings.general;
  at.unsure_threshold.value = Math.min(at.unsure_threshold.dataset.wish ?? at.unsure_threshold.dataset.start, spamFrom);   // weicht aus und kommt zurück
  const unsureFrom = current(at.unsure_threshold), mails = state.dots.filter(d => d.learned);
  for (const input of [at.spam_threshold, at.unsure_threshold]) input.previousElementSibling.textContent = precise.format(current(input));
  const hits = from => mails.filter(d => d.score >= from), then = hits(spamFrom), before = hits(now.spam_threshold);
  const wrong = then.filter(d => d.truth === "ham").length, errors = wrong ? plural(wrong, "bekannter Irrtum", "bekannte Irrtümer") : t("kein bekannter Irrtum");
  const between = mails.filter(d => d.score >= unsureFrom && d.score < spamFrom).length;
  if (!serious) $("diet").textContent = spamFrom >= .97 ? t("Feinschmecker: Dieter rührt nur an, was mit größter Sicherheit Spam ist. Mehr Spam bleibt liegen.") :
    spamFrom >= .85 ? t("Gesunder Hunger: der beste Kompromiss für die meisten.") :
    t("Allesfresser: Dieter erwischt mehr Spam, aber auch leichter eine Mail, die du behalten wolltest.");
  $("effect").textContent = spamFrom >= 1 ? t("So käme fast nichts mehr in den Spamordner, nur was auf der Sperrliste steht.") : !mails.length ? t("Je höher, desto vorsichtiger. Sobald Mails beurteilt sind, steht hier, was sich ändern würde.") :
    spamFrom === now.spam_threshold ? t("In den letzten {0} Tagen: {1} im Spamordner, davon {2}.", state.overview.days, plural(then.length, "Mail", "Mails"), errors) :
    t("In den letzten {0} Tagen: {1} im Spamordner statt {2}, davon {3}.", state.overview.days, plural(then.length, "Mail", "Mails"), number.format(before.length), errors);
  $("effect-unsure").textContent = !mails.length ? t("Solche Mails bleiben liegen und warten hier auf deine Entscheidung.") :
    t("{0} im selben Zeitraum zum Durchsehen gewesen.", plural(between, "Mail wäre", "Mails wären"));
}

let last = null;   // das zuletzt geänderte Feld
$("general").addEventListener("input", event => {
  last = event.target;
  if (last.name === "unsure_threshold") last.dataset.wish = last.value;
  effect();
  paint();
  $("general").querySelector(".save").hidden = !Object.keys(changes()).length;
});
// Ein ungültiger Wert in einem zugeklappten Bereich: Der Browser kann nur auf ihn zeigen, wenn er zu sehen ist.
$("general").addEventListener("invalid", event => {
  const box = event.target.closest("details");
  if (box) box.open = true;
}, true);
$("general").addEventListener("submit", async event => {
  event.preventDefault();
  const wanted = changes(), before = state.settings.general.language, groups = () => [...$("general").querySelectorAll(".group")], place = groups().indexOf(last?.closest(".group"));
  if ("serious" in wanted && !await ask(tone("Serious Mode einschalten?", "Serious Mode ausschalten?"),
    tone("Dann machen Dieter, Umkleide und Medaillen Pause, und alles sieht schlicht aus. Weg ist nichts: Es zählt im Hintergrund weiter und ist nach dem Zurückschalten wieder da. Das gilt für alle Zugänge auf dieser Maschine.",
      "Dann wird es bunt, mit Maskottchen, Sprüchen und Medaillen. Am Filtern ändert sich nichts. Das gilt für alle Zugänge auf dieser Maschine."), t("Umschalten"))) return;
  try {
    await busy(event.submitter || $("general").querySelector(".save .solid"), async () => {
      state.settings = await api("settings", wanted);
    });
    if (state.settings.general.serious !== serious) history.replaceState({ switched: true }, "", "#uebersicht");   // dort wird man begrüßt
    if (state.settings.general.serious !== serious || state.settings.general.language !== before || "game" in wanted) return location.reload();   // der Server liefert die andere Fassung
    drawSettings();
    groups()[place]?.querySelector("h2, summary").focus({ preventScroll: true });   // hier geht es mit der Tastatur weiter
    toast(tone("Gespeichert. Dieter hat sich eine Serviette umgebunden.", "Gespeichert."));
    await refresh();
  } catch (error) {
    complain(error);
  }
});
$("secret").addEventListener("submit", async event => {
  event.preventDefault();
  try {
    await busy(event.submitter || event.target.querySelector("button"), () => api("password", { old: $("secret-old").value, new: $("secret-new").value }));
    event.target.reset();
    toast(t("Neues Passwort gilt. Andere Geräte müssen sich neu anmelden."));
  } catch (error) {
    complain(error);
  }
});
