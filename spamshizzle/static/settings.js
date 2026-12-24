// Einstellungen

import { $, ago, api, ask, busy, complain, el, number, plural, refresh, serious, state, toast, tone } from "./core.js";

const precise = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const NUMBERS = {
  times: [
    ["ham_days", "Gelesenes gilt als erwünscht nach", "Tagen", "Was du gelesen im Posteingang liegen lässt, lernt der Filter dann als erwünscht."],
    ["confirm_days", "Aussortiertes gilt als Spam nach", "Tagen", "Holst du bis dahin nichts zurück, lernt der Filter aus seinen eigenen Treffern."],
    ["max_age_days", "Nur Mails anfassen, die höchstens", "Tage alt sind", "Ältere und gelesene bleiben, wo sie sind."],
  ],
  technical: [
    ["min_trained", "Filtern erst ab", "gelernten Mails je Sorte", "Mit weniger wird der Filter unzuverlässig."],
    ["learn_max", "Lernen aus den neuesten", "Mails je Ordner", ""],
    ["learn_interval", "Neu lernen alle", "Sekunden", ""],
    ["check_interval", "Sicherheitshalber nachsehen alle", "Sekunden", "Neue Post meldet der Server sofort, das hier fängt nur Aussetzer ab."],
  ],
};

const COLORS = serious ? [["", "Königsblau", "#1c2b63"], ["#1f5a43", "Tannengrün"], ["#0f5563", "Petrol"], ["#6a1f35", "Bordeaux"], ["#4b2a66", "Aubergine"], ["#37414f", "Schiefer"],
  ["#7a3d1a", "Kupfer"]] : [["", "Frühstücks\u00adfleisch", "#ffb1bd"], ["#a9cf6a", "Erbseneintopf"], ["#8fc1d9", "Ölsardine"], ["#c3a6ea", "Blaukraut"], ["#ffb066", "Kürbissuppe"], ["#f0cf4a", "Senfgurke"],
  ["#cfc8bf", "Haferschleim"]];
const THEMES = [["auto", "wie das Gerät"], ["light", "immer hell"], ["dark", "immer dunkel"]];

/** Beim Öffnen frisch vom Filter: Ein anderes Gerät kann inzwischen etwas geändert haben. */
export async function openSettings() {
  try {
    state.settings = await api("settings");
  } catch (error) {
    complain(error);
  }
  drawSettings();
}

function drawSettings() {
  if (state.overview.who) return drawSecret();
  const g = state.settings.general;
  const count = ([key, before, after, help]) => el("label", { className: "line" }, el("span", { textContent: before }),
    el("input", { type: "number", name: key, value: g[key], min: 1, required: true }), el("span", { textContent: after }),
    help ? el("small", { textContent: help }) : null);
  const slider = (key, label, min, max) => el("label", { className: "slider" }, el("span", { textContent: label }),
    el("output", {}), el("input", { type: "range", name: key, min, max, step: .01, value: g[key] }));
  const list = (key, label, help) => el("label", { className: "field" }, el("span", { textContent: label }),
    el("textarea", { name: key, rows: Math.min(12, Math.max(4, g[key].length + 1)), spellcheck: false, value: g[key].join("\n") }), el("small", { textContent: help }));
  $("general").replaceChildren(
    el("section", { className: "group" }, el("h2", { textContent: tone("Appetit", "Strenge") }), serious ? null : el("p", { id: "diet", className: "help" }),
      slider("spam_threshold", "In den Spamordner ab", Math.min(.7, g.spam_threshold), 1), el("p", { id: "effect", className: "effect" }),
      slider("unsure_threshold", "Unsicher ab", .5, .95), el("p", { className: "effect", id: "effect-unsure" })),
    el("section", { className: "group" }, el("h2", { textContent: "Absender" }),
      el("div", { className: "pair" }, list("block", "Immer aussortieren", "Eine Adresse oder Domain je Zeile. firma.example gilt auch für mail.firma.example."),
        list("allow", "Nie aussortieren", "Gilt nur, solange der Absender nicht nachweislich gefälscht ist."))),
    el("section", { className: "group" }, el("h2", { textContent: tone("Haltbarkeit", "Fristen") }), ...NUMBERS.times.map(count)),
    el("section", { className: "group" }, el("h2", { textContent: "Aussehen" }),
      el("label", { className: "line" }, el("input", { type: "checkbox", name: "serious", checked: g.serious }), el("span", { textContent: "Serious Mode" }),
        el("small", { textContent: tone("Ohne Dieter, ohne Witze, ohne Schinken. Für Vorgesetzte und Bildschirmfotos.", "Schlichte Oberfläche. Ausgeschaltet kommt Dieter zurück, und mit ihm die Witze.") })),
      drawColors(g),
      el("div", { className: "themes", role: "radiogroup", "aria-label": "Hell oder dunkel" }, ...THEMES.map(([value, label]) =>
        el("label", {}, el("input", { type: "radio", name: "theme", value, checked: g.theme === value }), label)))),
    el("section", { className: "group" }, el("h2", { textContent: "Impressum" }),
      el("label", { className: "field" }, el("textarea", { name: "imprint", rows: 4, value: g.imprint, "aria-label": "Impressum", placeholder: "Name\nAnschrift\nMailadresse" }),
        el("small", {}, "Nur nötig, wenn andere diese Seite erreichen und sie geschäftsmäßig betrieben wird. Es steht dann ohne Anmeldung auf der Seite ",
          el("a", { href: "/impressum", textContent: "Impressum" }), "."))),
    el("details", { className: "group" }, el("summary", { textContent: tone("Für Küchenchefs", "Für Fortgeschrittene") }), ...NUMBERS.technical.map(count)),
    el("div", { className: "save", hidden: true }, el("button", { className: "solid", textContent: "Speichern", "data-busy": "Wird gespeichert …" }),
      el("button", { className: "plain", type: "button", textContent: "Verwerfen", on: { click: drawSettings } })));
  drawSecret();
  $("about").textContent = `Version ${state.overview.version}. Erreichbar unter ${state.settings.address}, Konfiguration in ${state.settings.file}.`;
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
    who ? el("p", { className: "help", textContent: `Dein Zugang zu ${who}. Er zeigt nur dieses Postfach. Das Passwort deines Mailkontos bleibt, wie es ist.` }) :
    serious ? "" : el("p", { className: "help", textContent: "Das Passwort dieser Oberfläche." }),
    el("input", { type: "text", autocomplete: "username", value: "spamshizzle", hidden: true }),   // für Passwortverwalter
    el("div", { className: "pair" }, password("secret-old", "Bisheriges", "current-password"), password("secret-new", "Neues, mindestens 8 Zeichen", "new-password")),
    el("button", { className: "verdict", textContent: "Passwort ändern" }));
}

// --- Farben: Der Server rechnet aus der gewählten einen ganzen Anstrich, hier wird nur probeweise umgeschaltet ---

function drawColors(g) {
  const own = g.color && !COLORS.some(([value]) => value === g.color);
  const dot = color => { const node = el("i"); node.style.background = color; return node; };
  const picker = el("input", { type: "color", value: g.color || COLORS[0][2], "aria-label": "Eigene Farbe auswählen", on: { input: () => {
    picker.previousElementSibling.checked = true;
    picker.previousElementSibling.value = picker.value;
  } } });
  return el("div", { className: "colors", role: "radiogroup", "aria-label": "Farbe" }, ...COLORS.map(([value, label, shown]) =>
    el("label", { className: "color" }, el("input", { type: "radio", name: "color", value, checked: g.color === value }), dot(shown || value), label)),
    el("label", { className: "color" }, el("input", { type: "radio", name: "color", value: own ? g.color : picker.value, checked: own }), picker, tone("Selbst angerührt", "Eigene")));
}

function paint() {
  const { color, theme } = Object.fromEntries(new FormData($("general"))), now = state.settings.general;
  const wanted = color === now.color && theme === now.theme ? "/farbe.css" : "/farbe.css?" + new URLSearchParams({ color, theme });
  if ($("paint").getAttribute("href") !== wanted) $("paint").href = wanted;
}

// --- Adressbücher ---

function drawBooks() {
  const packed = state.settings.moving.books.map(book => el("li", {}, el("strong", { textContent: book.name }),
    el("p", { textContent: `${book.user}. Mitgebracht, es fehlt noch das Passwort.` }),
    el("div", { className: "actions" }, el("button", { className: "plain", type: "button", textContent: "Eingeben", on: { click: () => {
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
      el("p", { textContent: `${book.user}, ${plural(book.count, "Adresse", "Adressen")}. ` +
        (book.problem || (book.ok ? `Zuletzt abgeglichen ${ago(book.ok)}.` : "Wird gerade zum ersten Mal abgeglichen.")) }),
      el("div", { className: "actions" },
        el("button", { className: "plain", type: "button", textContent: "Abgleichen", "data-busy": "Läuft …", on: { click: act("books/sync", "Adressbuch abgeglichen.") } }),
        el("button", { className: "plain", type: "button", textContent: "Entfernen", on: { click: async event => {
          const button = event.target;
          if (await ask("Adressbuch entfernen?", `Der Filter vergisst die Adressen aus ${book.name}. Am Adressbuch selbst ändert sich nichts.`, "Entfernen")) {
            act("books/delete", "Adressbuch entfernt.")({ target: button });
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
    toast(tone(`${plural(count, "Stammgast steht", "Stammgäste stehen")} jetzt auf der Liste.`, `Abonniert, ${plural(count, "Adresse", "Adressen")} übernommen.`));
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
    `Sie ersetzt, was hier gelernt ist: ${number.format(learned.spam)} Spam-Mails und ${number.format(learned.ham)} erwünschte. ` +
    "Postfächer von hier bleiben, mitgebrachte kommen dazu.", tone("Auspacken", "Einspielen"))) return;
  try {
    const report = await busy($("restore"), () => api("restore", file));
    state.settings = report.settings;
    await refresh();
    drawSettings();
    toast(tone("Angekommen! ", "Eingespielt. ") + `Der Filter kennt jetzt ${number.format(report.learned.spam)} Spam-Mails und ${number.format(report.learned.ham)} erwünschte.` +
      (report.missing.length ? " Bitte noch die Passwörter der Postfächer eingeben." : ""));
    if (state.settings.moving.accounts.length) location.hash = "postfaecher";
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
    } else if (input.name === "imprint") {
      out.imprint = input.value;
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
  if (current(at.unsure_threshold) > spamFrom) at.unsure_threshold.value = spamFrom;
  const unsureFrom = current(at.unsure_threshold), mails = state.dots.filter(d => d.learned);
  for (const input of [at.spam_threshold, at.unsure_threshold]) input.previousElementSibling.textContent = precise.format(current(input));
  const hits = from => mails.filter(d => d.score >= from), then = hits(spamFrom), before = hits(now.spam_threshold);
  const wrong = then.filter(d => d.truth === "ham").length;
  if (!serious) $("diet").textContent = spamFrom >= .97 ? "Feinschmecker: Dieter rührt nur an, was mit größter Sicherheit Spam ist. Mehr Spam bleibt liegen." :
    spamFrom >= .85 ? "Gesunder Hunger: der beste Kompromiss für die meisten." :
    "Allesfresser: Dieter erwischt mehr Spam, aber auch leichter eine Mail, die du behalten wolltest.";
  $("effect").textContent = !mails.length ? "Je höher, desto vorsichtiger. Sobald Mails beurteilt sind, steht hier, was sich ändern würde." :
    `In den letzten ${state.overview.days} Tagen: ${plural(then.length, "Mail", "Mails")} im Spamordner` +
    (spamFrom === now.spam_threshold ? "" : ` statt ${number.format(before.length)}`) +
    `, davon ${wrong ? plural(wrong, "bekannter Irrtum", "bekannte Irrtümer") : "kein bekannter Irrtum"}.`;
  $("effect-unsure").textContent = !mails.length ? "Solche Mails bleiben im Posteingang und warten hier auf deine Entscheidung." :
    `${plural(mails.filter(d => d.score >= unsureFrom && d.score < spamFrom).length, "Mail wäre", "Mails wären")} im selben Zeitraum zum Durchsehen gewesen.`;
}

$("general").addEventListener("input", () => {
  effect();
  paint();
  $("general").querySelector(".save").hidden = !Object.keys(changes()).length;
});
$("general").addEventListener("submit", async event => {
  event.preventDefault();
  try {
    await busy(event.submitter || $("general").querySelector(".save .solid"), async () => {
      state.settings = await api("settings", changes());
    });
    if (state.settings.general.serious !== serious) return location.reload();   // der Server liefert die andere Fassung
    drawSettings();
    toast("Gespeichert." + tone(" Dieter hat sich eine Serviette umgebunden.", ""));
    await refresh();
  } catch (error) {
    complain(error);
  }
});
$("secret").addEventListener("submit", async event => {
  event.preventDefault();
  try {
    await api("password", { old: $("secret-old").value, new: $("secret-new").value });
    event.target.reset();
    toast("Neues Passwort gilt. Andere Geräte müssen sich neu anmelden.");
  } catch (error) {
    complain(error);
  }
});
