// Einstellungen

import { $, api, busy, complain, el, number, plural, refresh, score, state, toast } from "./core.js";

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

export function drawSettings() {
  const g = state.settings.general;
  const count = ([key, before, after, help]) => el("label", { className: "line" }, el("span", { textContent: before }),
    el("input", { type: "number", name: key, value: g[key], min: 1, required: true }), el("span", { textContent: after }),
    help ? el("small", { textContent: help }) : null);
  const slider = (key, label, min, max) => el("label", { className: "slider" }, el("span", { textContent: label }),
    el("output", { textContent: score.format(g[key]) }), el("input", { type: "range", name: key, min, max, step: .01, value: g[key] }));
  const list = (key, label, help) => el("label", { className: "field" }, el("span", { textContent: label }),
    el("textarea", { name: key, rows: Math.min(12, Math.max(4, g[key].length + 1)), spellcheck: false, value: g[key].join("\n") }), el("small", { textContent: help }));
  $("general").replaceChildren(
    el("section", { className: "group" }, el("h2", { textContent: "Strenge" }),
      slider("spam_threshold", "In den Spamordner ab", .7, .99), el("p", { id: "effect", className: "effect" }),
      slider("unsure_threshold", "Unsicher ab", .5, .95), el("p", { className: "effect", id: "effect-unsure" })),
    el("section", { className: "group" }, el("h2", { textContent: "Absender" }),
      el("div", { className: "pair" }, list("block", "Immer aussortieren", "Eine Adresse oder Domain je Zeile. firma.example gilt auch für mail.firma.example."),
        list("allow", "Nie aussortieren", "Gilt nur, solange der Absender nicht nachweislich gefälscht ist."))),
    el("section", { className: "group" }, el("h2", { textContent: "Fristen" }), ...NUMBERS.times.map(count)),
    el("details", { className: "group" }, el("summary", { textContent: "Für Fortgeschrittene" }), ...NUMBERS.technical.map(count)),
    el("div", { className: "save", hidden: true }, el("button", { className: "solid", textContent: "Speichern", "data-busy": "Wird gespeichert …" }),
      el("button", { className: "plain", type: "button", textContent: "Verwerfen", on: { click: drawSettings } })));
  const password = (id, label, complete) => el("label", { className: "field" }, el("span", { textContent: label }),
    el("input", { id, type: "password", autocomplete: complete, required: true, minLength: id === "secret-new" ? 8 : undefined }));
  $("secret").replaceChildren(el("h2", { textContent: "Passwort dieser Oberfläche" }),
    el("input", { type: "text", autocomplete: "username", value: "spamshizzle", hidden: true }),   // für Passwortverwalter
    el("div", { className: "pair" }, password("secret-old", "Bisheriges", "current-password"), password("secret-new", "Neues, mindestens 8 Zeichen", "new-password")),
    el("button", { className: "verdict", textContent: "Passwort ändern" }));
  $("about").textContent = `Version ${state.overview.version}. Erreichbar unter ${state.settings.address}, Konfiguration in ${state.settings.file}.`;
  effect();
}

function changes() {
  const g = state.settings.general, out = {};
  for (const input of $("general").querySelectorAll("[name]")) {
    const value = input.matches("textarea") ? input.value.split(/[\n,]/).map(s => s.trim()).filter(Boolean) : Number(input.value);
    if (String(value) !== String(g[input.name])) out[input.name] = value;
  }
  return out;
}

/** Was hätte die neue Schwelle an der Post der letzten 30 Tage geändert? */
function effect() {
  const at = $("general").elements, spamFrom = Number(at.spam_threshold.value), now = state.settings.general;
  if (Number(at.unsure_threshold.value) > spamFrom) at.unsure_threshold.value = spamFrom;
  const unsureFrom = Number(at.unsure_threshold.value), mails = state.dots.filter(d => d.learned);
  for (const input of [at.spam_threshold, at.unsure_threshold]) input.previousElementSibling.textContent = score.format(input.value);
  const hits = from => mails.filter(d => d.score >= from), then = hits(spamFrom), before = hits(now.spam_threshold);
  const wrong = then.filter(d => d.truth === "ham").length;
  $("effect").textContent = !mails.length ? "Je höher, desto vorsichtiger. Sobald Mails beurteilt sind, steht hier, was sich ändern würde." :
    `In den letzten ${state.overview.days} Tagen: ${plural(then.length, "Mail", "Mails")} im Spamordner` +
    (spamFrom === now.spam_threshold ? "" : ` statt ${number.format(before.length)}`) +
    `, davon ${wrong ? plural(wrong, "bekannter Irrtum", "bekannte Irrtümer") : "kein bekannter Irrtum"}.`;
  $("effect-unsure").textContent = !mails.length ? "Solche Mails bleiben im Posteingang und warten hier auf deine Entscheidung." :
    `${plural(mails.filter(d => d.score >= unsureFrom && d.score < spamFrom).length, "Mail wäre", "Mails wären")} im selben Zeitraum zum Durchsehen gewesen.`;
}

$("general").addEventListener("input", () => {
  effect();
  $("general").querySelector(".save").hidden = !Object.keys(changes()).length;
});
$("general").addEventListener("submit", async event => {
  event.preventDefault();
  try {
    await busy(event.submitter || $("general").querySelector(".save .solid"), async () => {
      state.settings = await api("settings", changes());
    });
    drawSettings();
    toast("Gespeichert.");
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
