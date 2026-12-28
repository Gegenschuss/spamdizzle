// Die Oberfläche von spamdizzle ohne Server: Alles, was hier nicht aus dem Programm kommt, steht in diesem Ordner. Diese Datei läuft
// zuerst und fängt ab, was sonst an den Server ginge. Es verlässt den Browser nicht, auch kein Passwort, das jemand versehentlich eintippt.

import { office } from "./answers.js";
import { installable } from "./install.js";
import { stylesheet } from "./palette.js";
import { answer as game } from "./saves.js";

const LANGUAGES = ["de", "en", "es", "fr", "pt"], KEY = "spamdizzle-demo";
const html = document.documentElement, { lang } = html, { part } = html.dataset, serious = html.classList.contains("serious");
const never = new Promise(() => {});
/** Wie die Dateien heißen, legt page_name in build.py fest */
const page = (which, code, plain) => which === "index" && code === "en" && plain ? "index.html" : `${which === "index" ? "" : which + "-"}${code}${plain ? "" : "-morespam"}.html`;
const liked = (navigator.languages || []).map(one => one.slice(0, 2).toLowerCase()).find(one => LANGUAGES.includes(one)) || "en";
const spoken = choice => LANGUAGES.includes(choice) ? choice : liked;   // „wie der Browser“

// --- Was jemand geändert hat, gilt bis zum Schließen des Tabs ---

let kept = null;
try { kept = JSON.parse(sessionStorage.getItem(KEY)); } catch { /* dann eben ohne */ }
const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* gilt dann nur bis zum Neuladen */ } };
async function go(address) {
  keep();
  location.replace(address + location.hash);
  await never;
}
if (!kept && !location.search && part === "index" && lang === "en" && serious && liked !== "en") await go(page("index", liked, true));   // die Startseite ist englisch, ab hier geht es in der eigenen Sprache weiter. Wer sie auf Englisch installiert hat, bleibt dabei
kept ??= {};
kept.general ??= {};
if (kept.wish) {   // in den Einstellungen umgeschaltet: Das Programm liefert dann eine andere Seite, hier ist sie eine eigene Datei
  delete kept.wish;
  const wanted = page(part, spoken(kept.general.language), kept.general.serious ?? serious);
  if (wanted !== page(part, lang, serious)) {
    kept.note = history.state;
    await go(wanted);
  }
}
if (kept.note) history.replaceState(kept.note, "");   // daran erkennt app.js, dass es jemanden zu begrüßen gibt
delete kept.note;
kept.general.serious = serious;
if (spoken(kept.general.language) !== lang) kept.general.language = lang;
if (kept.lang !== lang) for (const list of ["allow", "block"]) delete kept.general[list];   // die Absender heißen in jeder Sprache anders
kept.lang = lang;
keep();

// --- Die Leiste oben ---

const bar = document.querySelector(".demo"), install = bar.querySelector("[data-install]");
installable(install, install, () => {
  bar.querySelector("p").hidden = true;
  bar.querySelector("[data-how]").hidden = false;
});
bar.querySelector("[data-look]").addEventListener("click", () => { kept.note = { switched: true }; keep(); });
bar.querySelector("[data-reset]").addEventListener("click", () => {
  try { sessionStorage.removeItem(KEY); } catch { /* war ohnehin leer */ }
  kept = {};
  keep();   // leer, aber da: Sonst ginge es auf der englischen Startseite gleich in die Sprache des Browsers
  history.replaceState(null, "", location.pathname);
  location.reload();
});
addEventListener("pageshow", event => { if (event.persisted) location.reload(); });   // zurück aus dem Spiel, das im Dunkeln begann

// --- Farben ---

const real = window.fetch.bind(window), stand = await real(`stand-${lang}.json`).then(response => response.json());
const sheet = new CSSStyleSheet();
document.adoptedStyleSheets = [sheet];
function paint(query = "") {
  const wanted = new URLSearchParams(query), { color, theme } = { ...stand.settings.general, ...kept.general };
  sheet.replaceSync(stylesheet(stand.colors[Number(serious)], wanted.get("color") ?? color, wanted.get("theme") ?? theme, serious));
}
paint();

// --- Antworten statt Server ---

const answer = office(stand, kept, { game, say: text => stand.says[text] || text });
window.fetch = async (address, options = {}) => {
  const path = String(address);
  if (path === "/dieter.json") return new Response(JSON.stringify(kept.dieter.on));
  if (!path.startsWith("/api/")) return real(path.replace(/^\//, ""), options);
  const [status, body] = answer(path.slice(5), options.body), text = JSON.stringify(body);
  if (options.body !== undefined) {
    if (path === "/api/settings" && ["serious", "language"].some(name => options.body.includes(`"${name}"`))) kept.wish = true;
    keep();
    if (path === "/api/settings") paint();
  }
  return new Response(text, { status, headers: { "Content-Type": "application/json" } });
};

// --- Der Name des Maskottchens steht im Programm schon in der Seite, die der Server schickt ---

const { name } = kept.dieter;
if (!serious && name !== html.dataset.name) {
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) texts.currentNode.data = texts.currentNode.data.replaceAll("Dieter", name);
  for (const label of ["title", "aria-label"]) for (const node of document.querySelectorAll(`[${label}*="Dieter"]`)) node.setAttribute(label, node.getAttribute(label).replaceAll("Dieter", name));
  html.dataset.name = name;
}
html.classList.toggle("gameless", !serious && kept.general.game === false);

if (part === "index") {
  const colors = document.getElementById("paint");   // settings.js probiert Farben aus, indem es hier eine andere Adresse einträgt
  new MutationObserver(() => paint(colors.getAttribute("href").split("?")[1])).observe(colors, { attributeFilter: ["href"] });
  await import("./app.js");
  const { toast } = await import("./core.js");
  document.getElementById("export").addEventListener("click", event => {
    event.preventDefault();
    toast(stand.says["Das geht in der Demo nicht, dahinter steckt hier kein echter Filter."], true);
  });
}
