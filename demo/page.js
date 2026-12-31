// Die Seite um das Spiel herum: Dose, Schild, Hüte und der Spielstand

import { $, ask, complain, el, lang, number, plural, state, t, toast } from "./core.js";
import { dress, hop, placeDieter, surface, swallow, wakeDieter } from "./dieter.js";
import { installable } from "./install.js";
import { chapters, checked, kept, lasting, news, playing, replace, tins, wipe } from "./saves.js";

const HATS = ["", "pot#a9b4bd", "captain#ffffff", "viking#a9b4bd", "crown#f7c232", "straw#f0cf7a", "party#e23f83", "cap#2f6fde", "propeller#d8342f", "halo#f7c232"];
const MEAL = 120000, GIFT = 12;   // so oft frisst der Filter, den es hier nicht gibt, und so viel hat er beim ersten Besuch schon gefressen

for (const node of document.querySelectorAll("[data-t]")) node.textContent = t(node.textContent.trim());
for (const name of ["title", "aria-label"]) for (const node of document.querySelectorAll(`[${name}]`)) node.setAttribute(name, t(node.getAttribute(name)));
document.title = t("Dosenrausch");
$("nav").querySelector(`[lang="${lang}"]`).setAttribute("aria-current", "page");
$("manifest").href = `app-${lang}.webmanifest`;
installable($("app-offer"), $("install"), () => {
  $("how").textContent = t("Tippe neben der Adresse auf „Teilen“, bei neueren iPhones dort im Menü. Dann auf „Zum Home-Bildschirm“, oft erst nach „Mehr anzeigen“. Dort beginnt ein eigener Spielstand, den bisherigen nimmst du als Datei mit.");
});
$("filter").href = lang === "en" ? "../" : `../${lang}.html`;
if ($("imprint")) $("imprint").href = `../impressum-${lang}.html`;

let hat = 0;
try { hat = Math.max(0, HATS.indexOf(localStorage.getItem("dosenrausch-hut") || "")); } catch { /* dann eben ohne */ }
const wear = () => {
  const on = HATS[hat] ? { hat: HATS[hat] } : {};
  state.settings = { dieter: { on } };   // im Spiel hilft der Hut mit
  dress(on).catch(complain);
};
state.overview = { who: "", active: true, accounts: [{ name: "", problem: "" }], learned: { spam: 1, ham: 1 }, need: 1, belly: 0, medals: [], total: { eaten: kept().counted || GIFT } };
setInterval(() => { if (!document.hidden) state.overview.total.eaten++; }, MEAL);

// --- Hinein und wieder heraus ---

let game = null;
async function show() {
  const inside = location.hash === "#spiel";
  for (const id of ["hero", "view-uebersicht"]) $(id).hidden = inside;
  $("view-spiel").hidden = !inside;
  if (!inside) {
    game?.leave();
    wakeDieter();
    describe();
    if (location.hash === "#umkleide") $("hat").focus();   // „Zur Umkleide“ steht im Spiel, wenn die Dose keinen Hut trägt
    return;
  }
  try {
    game ??= await import("./game.js");
    await game.enter();
    if (!lasting) toast(t("Dein Browser speichert hier nichts. Der Spielstand hält nur, bis du die Seite schließt."), true);
  } catch (error) {
    game?.leave();
    location.hash = "";
    complain(error);
  } finally {
    surface();
  }
}
addEventListener("hashchange", show);
news.addEventListener("kept", () => { if (location.hash !== "#spiel") describe(); });   // wer mitten im letzten Schlag geht, bekommt den Sieg erst kurz danach

// --- Spielstand ---

function describe() {
  const shelf = tins(), [level, sum] = shelf[playing()] || [0, 0];
  const text = level ? `${plural(level - 1, "geschafftes Level", "geschaffte Level")}, ${plural(sum, "Stern", "Sterne")}` : t("Noch keiner. Die Dose ist leer.");
  $("kept").textContent = shelf.some((one, tin) => one && tin !== playing()) ? t("Dose {0}: {1}", number.format(playing() + 1), text) : text;
  for (const id of ["save", "wipe"]) $(id).disabled = !level;
}
$("hat").addEventListener("click", () => {
  hat = (hat + 1) % HATS.length;
  try { localStorage.setItem("dosenrausch-hut", HATS[hat]); } catch { /* gilt dann nur für diesen Besuch */ }
  wear();
  hop();
});
$("save").addEventListener("click", () => {
  const stand = kept(), url = URL.createObjectURL(new Blob([JSON.stringify(stand)], { type: "application/json" }));
  el("a", { href: url, download: `dosenrausch-${stand.level}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});
$("load").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", async () => {
  const [file] = $("file").files;
  $("file").value = "";
  if (!file) return;
  const stand = file.size < 1e5 ? checked(chapters(await file.text().then(JSON.parse).catch(() => null))) : null;
  if (!stand) return toast(t("Diese Datei ist kein Spielstand."), true);
  if (kept().level && !await ask(t("Spielstand ersetzen?"), t("Der jetzige ist dann weg."), t("Ersetzen"), true)) return;
  replace(stand);
  state.overview.total.eaten = Math.max(state.overview.total.eaten, stand.counted || 0);
  describe();
  hop();
});
$("wipe").addEventListener("click", async () => {
  if (!await ask(t("Spielstand löschen?"), t("Danach geht es wieder ganz von vorn los."), t("Löschen"), true)) return;
  wipe();
  state.overview.total.eaten = GIFT;
  describe();
  $("load").focus();
});
addEventListener("storage", () => { if (!$("hero").hidden) describe(); });   // in einem anderen Tab gespielt

// Das Schild versteht nicht jeder als Knopf. Hartnäckiges Anstupsen führt auch hinein.
let pokes = 0;
$("reach").addEventListener("click", () => swallow());
$("poke").addEventListener("click", () => { if (++pokes % 3 === 0) swallow(t("Na gut. Komm rein, aber wisch dir die Finger ab.")); });
wear();
$("app").hidden = false;
placeDieter("poke");
await show();
