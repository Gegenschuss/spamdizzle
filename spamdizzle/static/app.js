// Anmeldung, Bereiche und der regelmäßige Abgleich mit dem Filter

import { $, api, ask, busy, called, chosen, clock, complain, el, isOpen, isWrong, longDay, moved, number, playful, serious, squeezed, state, t, toast, tone } from "./core.js";
import { drawOverview, drawSieve } from "./overview.js";
import { drawDoubts, drawMails, resetMails } from "./mails.js";
import { drawMailboxes, openMailboxes, resetMailboxes } from "./mailboxes.js";
import { openSettings, undress } from "./settings.js";
import { chomp, dress, hop, placeDieter, refuse, say, surface } from "./dieter.js";

const VIEWS = ["uebersicht", "mails", "postfaecher", "einstellungen", ...serious ? [] : ["umkleide", "medaillen"], ...playful ? ["spiel"] : []];
const POLL = 10000;
let first = true;
let build;   // zu welcher Fassung des Filters diese Seite gehört
let changed = 0;   // zählt eigene Änderungen: Was vorher abgefragt wurde, ist danach überholt

// --- Anmeldung ---

function showLogin(text = "") {
  $("app").hidden = true;
  $("login").hidden = false;
  placeDieter("door");
  if (!serious) fetch("/dieter.json").then(response => response.json()).then(dress).catch(() => {});
  $("login-error").textContent = text;
  $("password").focus();
}
addEventListener("signed-out", () => {
  game?.leave();
  if ($("login").hidden) showLogin(state.overview ? t("Du bist abgemeldet. Vielleicht ist die Anmeldung abgelaufen, oder das Passwort wurde geändert.") : "");
});

$("login").addEventListener("submit", async event => {
  event.preventDefault();
  $("login-error").textContent = "";
  try {
    await busy(event.target.querySelector(".solid"), () => api("login", { password: $("password").value }));
    $("password").value = "";
    first = true;
    await load();
  } catch (error) {
    $("login-error").textContent = error.message;
    $("password").select();
    refuse();
  }
});
$("logout").addEventListener("click", async () => {
  await api("logout", {}).catch(() => {});
  history.replaceState(null, "");   // wonach hier gesucht wurde, geht den Nächsten nichts an
  location.reload();
});

// --- Bereiche ---

/** Wer nur sein eigenes Postfach sieht, hat keine Postfächer zu verwalten */
const view = () => location.hash.startsWith("#postfaecher") && state.overview?.who ? "uebersicht" : VIEWS.includes(location.hash.slice(1).split("/")[0]) ? location.hash.slice(1).split("/")[0] : "uebersicht";

function show() {
  const name = view();
  for (const id of VIEWS) $("view-" + id).hidden = id !== name;   // sonst spränge der Browser zum Ziel des Verweises
  $("hero").hidden = name !== "uebersicht";
  if (name !== "einstellungen") undress();
  if (!serious) {
    $("party")?.close();   // zurück im Browser
    // Erst hinaus, dann hinein: Das Maskottchen gibt es nur einmal, und wer geht, stellt es auf die Übersicht zurück
    const places = [[visitWardrobe, "umkleide"], [visitGame, "spiel"]].map(([visit, id]) => [visit, name === id && Boolean(state.overview)]);
    for (const [visit, open] of places.sort(([, a], [, b]) => a - b)) visit(open);
    if (name !== "medaillen") medals?.clearMedals();
  }
  for (const link of $("nav").children) {
    if (link.hash === "#" + name) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
  }
  $("account-box").hidden = !state.overview || state.overview.accounts.length < 2 || !["uebersicht", "mails"].includes(name);
  if (state.overview) draw(true);
}

/** Die Umkleide wird erst geladen, wenn jemand hineingeht, und danach wieder leer geräumt. */
let wardrobe = null;
async function visitWardrobe(open) {
  if (!open) return wardrobe?.leave();
  try {
    wardrobe ??= await import("./wardrobe.js");
  } catch {
    return toast(t("Der Filter antwortet nicht."), true);
  }
  if (view() === "umkleide") wardrobe.enter();
}

/** Das Spiel ebenso */
let game = null;
async function visitGame(open) {
  if (!open) return game?.leave();
  try {
    game ??= await import("./game.js");
    await game.enter();
  } catch (error) {
    game?.leave();
    if (location.hash === "#spiel") location.hash = "uebersicht";
    complain(error.status ? error : new Error(t("Das Spiel klemmt. Dem Filter ist das egal, der arbeitet weiter.")));
  } finally {
    surface();
  }
}

/** Was mit Medaillen zu tun hat, kommt auch erst, wenn es gebraucht wird: für die Vitrine oder eine Siegesfeier */
let medals = null;
async function withMedals(work) {
  try {
    medals ??= await import("./medals.js");
  } catch {
    return toast(t("Der Filter antwortet nicht."), true);
  }
  await work(medals).catch(complain);
}
/** Gefeiert wird nur, wenn gerade jemand zusieht und nichts anderes tut */
function celebrate() {
  if (!document.hidden && idle() && !state.overview.greet && view() !== "mails" && state.overview.medals.some(([, , goal, have, won]) => have >= goal && !won)) withMedals(({ celebrate }) => celebrate());
}

function draw(entering) {
  const name = view();
  if (name === "medaillen") withMedals(async ({ drawMedals }) => { if (view() === name) drawMedals(); });
  if (name === "uebersicht") {
    drawOverview();
    if (entering) drawSieve();   // solange die Übersicht verborgen war, fehlte ihr die Breite
  }
  if (name === "mails") drawMails(entering, location.hash.split("/")[1]);
  if (name === "postfaecher") { if (entering) openMailboxes(); else drawMailboxes(false); }
  if (name === "einstellungen" && entering) openSettings();
}
addEventListener("popstate", moved);
addEventListener("hashchange", () => { show(); scrollTo(0, 0); });

$("account").addEventListener("change", () => {
  state.account = $("account").value;
  resetMails();
  drawBar();
  draw(true);
});

const calm = new Set();   // Warnungen, die in diesem Fenster schon gelesen sind

/** Eine Mailbombe: Wer sie bekommt, soll nach der einen Mail suchen, die darin untergehen soll. */
function drawFlood(hit) {
  // Gerundet, sonst läse ein Vorleseprogramm die Warnung bei jeder neuen Mail wieder vor.
  const text = hit.map(({ name, flood }) => [name, `${longDay.format(flood.from * 1000)}, ${clock.format(flood.from * 1000)}`,
    number.format([10000, 5000, 2500, 1000, 500, 250, 100, 50].find(n => flood.mails >= n) || 25)]).map(a =>
    tone("Jemand will Dieter mästen: Seit {1} kamen in „{0}“ mindestens {2} Mails von lauter Fremden.", "Mailflut in „{0}“: Seit {1} kamen mindestens {2} Mails von unbekannten Absendern.", ...a)).join(" ");
  if ($("flood").dataset.text === text) return;
  $("flood").dataset.text = text;
  $("flood").hidden = !hit.length;
  $("flood").replaceChildren(...hit.length ? [text, " ", t("Betrüger verstecken so gern eine einzelne Mail. Such nach einer von Bank, Shop oder Anbieter, die etwas bestätigt, das du nicht veranlasst hast."), " ",
    el("button", { type: "button", className: "plain", textContent: t("Verstanden"), on: { click: () => { for (const a of hit) calm.add(a.name + a.flood.from); drawFlood([]); $("headline").focus(); } } })] : []);
}

function drawBar() {
  const { accounts, active, error, repaired } = state.overview, ill = accounts.filter(a => a.problem);
  $("running").textContent = !accounts.length ? t("kein Postfach") : !ill.length ? state.overview.who ? active && accounts[0].active ? t("läuft") : t("Probelauf") : t("läuft auf {0}", state.overview.machine) :
    ill.length === 1 ? t("{0} gestört", ill[0].name) : t("{0} von {1} Postfächern gestört", ill.length, accounts.length);
  $("running").classList.toggle("off", !accounts.length || ill.length > 0);
  if (ill.length && !state.overview.who) $("running").href = "#postfaecher" + (ill.length === 1 ? "/" + encodeURIComponent(ill[0].name) : ""); else $("running").removeAttribute("href");
  $("mode-dry").setAttribute("aria-pressed", !active);
  $("mode-active").setAttribute("aria-pressed", active);
  $("mode-dry").disabled = $("mode-active").disabled = Boolean(state.overview.who);
  const since = repaired && `${longDay.format(repaired * 1000)}, ${clock.format(repaired * 1000)}`;
  $("trouble").hidden = !error && repaired === null;
  $("trouble").textContent = error ? t("Die Konfigurationsdatei hat einen Fehler, es gelten die bisherigen Werte. {0}", error) :
    repaired ? tone("Dieter hatte einen Filmriss: Die Lerndaten waren beschädigt, etwa nach einem Stromausfall. Jetzt geht es mit der Sicherung vom {0} weiter, und der Rest wird von selbst nachgelernt.",
      "Die Lerndaten waren beschädigt, etwa nach einem Stromausfall. Es gilt wieder die Sicherung vom {0}. Was seitdem dazukam, lernt der Filter von selbst nach.", since) :
    repaired === 0 ? tone("Dieter hat das Gedächtnis verloren: Die Lerndaten waren beschädigt, und eine Sicherung gab es noch nicht. Gerade wird neu aus deinen Ordnern gelernt.",
      "Die Lerndaten waren beschädigt, und eine Sicherung gab es noch nicht. Der Filter lernt gerade neu aus deinen Ordnern.") : "";
  drawFlood(accounts.filter(a => a.flood && !calm.has(a.name + a.flood.from)));
  if (accounts.length !== $("account").length - 1 || accounts.some((a, i) => $("account").options[i + 1].value !== a.name)) {
    $("account").replaceChildren(el("option", { value: "", textContent: t("alle") }),
      ...accounts.map(a => el("option", { value: a.name, textContent: a.name })));
    if (!accounts.some(a => a.name === state.account)) state.account = "";
    $("account").value = state.account;
  }
  document.documentElement.classList.toggle("guest", Boolean(state.overview.who));
  const count = (id, test) => { const n = chosen().filter(test).length; $(id).textContent = n ? number.format(n) : ""; };
  count("count-open", isOpen);
  count("count-wrong", dot => isWrong(dot) && !dot.hidden);
  drawDoubts();
}

// --- Abgleich ---

/** Gerade füllt niemand etwas aus: Dann stört es nicht, wenn die Seite neu lädt */
const idle = () => ["uebersicht", "mails", "medaillen"].includes(view()) && !document.querySelector("dialog[open]") && !document.activeElement?.matches("input, textarea, select");

/** Gerade zwischen lustig und schlicht umgeschaltet */
const switched = history.state?.switched;
const WELCOME = [t("Da bin ich! Hat mich jemand vermisst?"), t("Endlich. Im Serious Mode darf man nicht mal rülpsen."), t("Puh. Ernst gucken geht auf den Falz.")];
function welcome() {
  history.replaceState(null, "");
  if (serious) return toast(t("Willkommen im Serious Mode. Alles Bisherige bleibt gespeichert."));
  say(WELCOME[Math.floor(Math.random() * WELCOME.length)]);
  hop();
}

async function load() {
  const before = state.overview?.stamp, known = state.dots.map(d => d.truth).join();
  const asked = changed, [overview, settings] = await Promise.all([api("overview"), first && api("settings")]);
  if (asked !== changed) return load();
  if (state.overview && state.overview.who !== overview.who) return location.reload();   // in einem anderen Tab hat sich jemand anderes angemeldet
  build ??= overview.build;
  if (build !== overview.build && idle()) return location.reload();   // der Filter wurde aktualisiert, die Seite ist noch die alte
  state.overview = overview;
  if (settings) state.settings = settings;
  const fresh = first || overview.stamp !== before;
  if (fresh) state.dots = await api("dots");
  if (first && !serious) {
    const { dieter } = state.settings;
    // Wer sich hier angemeldet hat, nennt es anders: einmal neu laden. Der Vermerk hängt an der Seite, nicht im Speicher des Browsers.
    if (dieter.name === called) {
      if (history.state?.called) history.replaceState(null, "");
    } else if (history.state?.called !== dieter.name) {
      history.replaceState({ ...history.state, called: dieter.name }, "");
      return location.reload();
    }
    if (!dieter.photo) import("./wardrobe.js").then(wardrobe => wardrobe.portrait(dieter.on)).catch(() => {});
  }
  $("login").hidden = true;
  $("app").hidden = false;
  const greeting = first && switched;
  if (first) {
    first = false;
    resetMails(true);
    resetMailboxes();
    dress(state.settings.dieter.on);
    placeDieter("poke");
    drawBar();
    show();
    drawSieve(true);
  } else {
    drawBar();
    draw(false);
    if (view() === "uebersicht" && (fresh || state.dots.map(d => d.truth).join() !== known)) drawSieve();
  }
  if (greeting) welcome();
  setTimeout(celebrate, greeting ? 4500 : 900);   // erst soll die Seite zu sehen sein
}
// Nach eigenen Änderungen alles neu holen, auch wenn der Filter selbst noch nichts Neues weiß
addEventListener("refresh", async event => {
  try {
    if (state.overview) state.overview.stamp = "";
    await load();
    event.detail.done();
  } catch (error) {
    event.detail.failed(error);
  }
});

let lastWidth = innerWidth, resizing = 0;
addEventListener("resize", () => {
  if (innerWidth === lastWidth) return;   // auf dem Telefon ändert schon das Scrollen die Höhe
  lastWidth = innerWidth;
  clearTimeout(resizing);
  squeezed();
  resizing = setTimeout(() => { if (state.overview && view() === "uebersicht") draw(true); }, 120);
});

let next = 0, silent = 0;
async function poll() {
  clearTimeout(next);
  if (!document.hidden && !$("app").hidden) {
    try {
      await load();
      silent = 0;
    } catch (error) {
      if (error.status !== 401) {
        $("running").textContent = tone("Dieter antwortet nicht", "Filter antwortet nicht");
        $("running").removeAttribute("href");
        $("running").classList.add("off");
        if (silent++) {   // einmal kann Zufall sein
          $("trouble").hidden = false;
          $("trouble").textContent = t("Der Filter ist von hier aus gerade nicht erreichbar. Vielleicht ist nur dieses Gerät in einem anderen Netz, dann sortiert er weiter. Ist die Maschine aus, bleibt neue Post unsortiert liegen, verloren geht nichts.");
        }
      }
    }
  }
  clearTimeout(next);
  next = setTimeout(poll, POLL);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });   // etwa auf dem Telefon wieder hervorgeholt

// --- Probelauf und aktiv ---

async function activate(active) {
  if (state.overview.active === active) return;
  if (active && !state.overview.accounts.length) {
    toast(tone("Ohne Postfach gibt es nichts zu fressen. Trag erst eins ein.", "Dafür braucht der Filter erst ein Postfach."));
    location.hash = "#postfaecher";
    return;
  }
  if (active && !await ask(tone("Dieter von der Leine lassen?", "Filter aktivieren?"),
    t("Der Filter legt Spam ab jetzt in den Spamordner, auch den ungelesenen der letzten Tage. Gelöscht wird nie etwas, und du kannst jederzeit zurück auf „{0}“.", tone("Nur schnuppern", "Probelauf")),
    tone("Fressen lassen", "Aktivieren"))) return;
  try {
    state.settings = await api("settings", { active });
    changed++;
    state.overview.active = active;
    drawBar();
    draw(false);
    if (active) chomp();
    toast(active ? tone("Mahlzeit! Spam kommt ab jetzt in den Spamordner.", "Aktiv. Spam kommt ab jetzt in den Spamordner.") :
      tone("Gabel weg. Ab jetzt bleibt alles liegen.", "Probelauf. Ab jetzt bleibt alles liegen."));
  } catch (error) {
    complain(error);
  }
}
$("mode-dry").addEventListener("click", () => activate(false));
$("mode-active").addEventListener("click", () => activate(true));

load().catch(error => { if (error.status !== 401) showLogin(error.message); });
next = setTimeout(poll, POLL);
