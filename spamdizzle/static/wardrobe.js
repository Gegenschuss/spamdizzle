// Die Umkleide: die Dose anziehen und taufen, Kostüme aufheben, ein Bild mitnehmen.
//
// Alles hier entsteht beim Hineingehen und verschwindet beim Verlassen wieder. Die Regale zeichnen nur, was gerade zu sehen
// ist, und ein Aussehen sind ein paar kurze Wörter.

import { $, api, ask, called, complain, el, graft, once, playful, state, svg, t, toast } from "./core.js";
import { dress, feed, hop, placeDieter } from "./dieter.js";
import { NAMES, lacking, missing } from "./medals.js";
import { BASE, CANS, COSTUMES, INK, MOST_EXTRAS, cheeksOf, clean, draw, picture, sketch, split } from "./parts.js";

// --- Was es gibt: [Teil, Name, Farbe von der Stange] ---

const NONE = ["", t("Nichts")];
const PARTS = {
  print: [NONE, ["half", t("Zweifarbig"), "#e2402f"], ["bands", t("Banderole"), "#d8342f"], ["stripes", t("Streifen"), "#ffd0a8"], ["dots", t("Punkte"), "#ff9c80"], ["checks", t("Karos"), "#ffc79c"], ["hearts", t("Herzchen"), "#e23f83"]],
  tin: [["silver", t("Weißblech")], ["gold", t("Gold")], ["copper", t("Kupfer")], ["rose", t("Rosé")], ["mint", t("Minze")], ["black", t("Schwarz")]],
  teeth: [["below", t("Einer unten")], ["one", t("Einer oben")], ["none", t("Zahnlos")], ["row", t("Volle Reihe")], ["six", t("Sechs Stück")], ["double", t("Oben und unten")], ["gap", t("Zahnlücke")], ["half", t("Halbe Reihe")], ["three", t("Drei einzelne")],
    ["milk", t("Milchzähne")], ["big", t("Ein großer")], ["crooked", t("Schief")], ["chipped", t("Abgebrochen")], ["hole", t("Karies")], ["gold", t("Goldzahn")], ["goldrow", t("Reihe mit Goldzahn")], ["braces", t("Zahnspange")],
    ["bunny", t("Hasenzähne")], ["bulldog", t("Hauer")], ["vampire", t("Vampir")], ["fang", t("Ein Eckzahn")], ["shark", t("Hai")], ["shiny", t("Zahnpastalächeln")]],
  glasses: [NONE, ["round", t("Runde Brille"), "#f7c232"], ["square", t("Eckige Brille"), INK], ["shades", t("Sonnenbrille"), INK], ["hearts", t("Herzbrille"), "#e23f83"], ["stars", t("Sternenbrille"), "#f7c232"], ["threed", t("3D-Brille"), "#ffffff"],
    ["monocle", t("Monokel"), "#f7c232"], ["patch", t("Augenklappe"), INK], ["goggles", t("Taucherbrille"), "#2fb5ac"], ["mask", t("Heldenmaske"), "#d8342f"]],
  lashes: [["", t("Keine")], ["long", t("Lange Wimpern")]],
  brows: [["", t("Keine")], ["thin", t("Dünn")], ["bushy", t("Buschig")], ["angry", t("Grimmig")], ["raised", t("Skeptisch")]],
  hair: [["", t("Glatze")], ["quiff", t("Tolle")], ["side", t("Seitenscheitel")], ["parted", t("Mittelscheitel")], ["fringe", t("Topfschnitt")], ["bob", t("Bob")], ["long", t("Lange Haare")], ["wavy", t("Wellen")], ["curls", t("Locken")], ["afro", t("Afro")],
    ["blowdry", t("Föhnwelle")], ["mohawk", t("Irokese")], ["spikes", t("Stachelkopf")], ["messy", t("Strubbelkopf")], ["mullet", t("Vokuhila")], ["dreads", t("Dreads")], ["elvis", t("Tolle mit Koteletten")], ["bunches", t("Zöpfchen")], ["braids", t("Geflochtene Zöpfe")],
    ["bun", t("Dutt")], ["ponytail", t("Pferdeschwanz")], ["palm", t("Palme")], ["professor", t("Zerstreut")], ["wreath", t("Haarkranz")], ["comb", t("Quer gekämmt")], ["three", t("Drei Haare")], ["kiss", t("Eine Locke")], ["stubble", t("Stoppeln")]],
  beard: [["", t("Rasiert")], ["mustache", t("Schnauzer")], ["twirl", t("Zwirbelbart")], ["walrus", t("Walrossbart")], ["full", t("Vollbart")], ["sailor", t("Seemannsbart")], ["goatee", t("Ziegenbart")]],
  hat: [["", t("Ohne")], ["chef", t("Kochmütze"), "#ffffff"], ["cap", t("Baseballkappe"), "#d8342f"], ["beanie", t("Wollmütze"), "#2f7a5a"], ["santa", t("Weihnachtsmütze"), "#c01038"], ["topper", t("Zylinder"), "#3c3844"], ["straw", t("Strohhut"), "#f0cf7a"],
    ["cowboy", t("Cowboyhut"), "#8a5433"], ["flat", t("Schiebermütze"), "#7a6a52"], ["beret", t("Baskenmütze"), "#2f4a80"], ["post", t("Postmütze"), "#f7c232"], ["captain", t("Kapitänsmütze"), "#ffffff"], ["crown", t("Krone"), "#f7c232"], ["viking", t("Wikingerhelm"), "#a9b4bd"],
    ["party", t("Partyhut"), "#e23f83"], ["propeller", t("Propellermütze"), "#f7c232"], ["pot", t("Kochtopf"), "#a9b4bd"], ["headband", t("Stirnband"), "#d8342f"], ["headphones", t("Kopfhörer"), "#ffffff"], ["ribbon", t("Schleife"), "#e23f83"], ["tiara", t("Diadem"), "#f7c232"], ["sunhat", t("Sommerhut"), "#fff0d2"], ["flowers", t("Blumenkranz"), "#e23f83"],
    ["bunny", t("Hasenohren"), "#ffffff"], ["cat", t("Katzenohren"), "#3c3844"], ["horns", t("Hörner"), "#d8342f"], ["laurel", t("Lorbeerkranz"), "#f7c232"], ["halo", t("Heiligenschein"), "#f7c232"]],
  top: [["", t("Nackt")], ["long", t("Lange Ärmel"), "#3f7be0"], ["short", t("Kurze Ärmel"), "#ffffff"], ["bare", t("Ohne Ärmel"), "#ff8a2b"]],
  pattern: [["", t("Einfarbig")], ["rings", t("Ringel"), "#2f4a80"], ["stripes", t("Streifen"), "#8ccbf5"], ["pinstripes", t("Nadelstreifen"), "#a9b4bd"], ["dots", t("Punkte"), "#d8342f"], ["plaid", t("Karos"), "#d8342f"], ["flowers", t("Blumen"), "#ffa9c4"],
    ["knit", t("Strickmuster"), "#ffffff"], ["hivis", t("Warnstreifen"), "#f3f6c8"], ["camo", t("Tarnflecken"), "#6d6e2d"]],
  extras: [["bow", t("Fliege"), "#d8342f"], ["tie", t("Krawatte"), "#d8342f"], ["loosetie", t("Lose Krawatte"), "#2f4a80"], ["collar", t("Kragen"), "#ffffff"], ["buttons", t("Knöpfe"), INK], ["zip", t("Reißverschluss"), "#a9b4bd"], ["lapels", t("Sakko"), "#2f4a80"], ["vest", t("Weste"), "#3c3844"],
    ["braces", t("Hosenträger"), "#d8342f"], ["bib", t("Latzhose"), "#3f7be0"], ["lacing", t("Lederhose"), "#8a5433"], ["apron", t("Schürze"), "#ffffff"], ["skirt", t("Rock"), "#e23f83"], ["tutu", t("Tutu"), "#ffa9c4"], ["belt", t("Gürtel"), "#8a5433"], ["scarf", t("Schal"), "#d8342f"], ["bandana", t("Halstuch"), "#d8342f"], ["boa", t("Federboa"), "#e23f83"],
    ["chain", t("Goldkette"), "#f7c232"], ["pearls", t("Perlenkette"), "#ffffff"], ["medal", t("Orden"), "#3f7be0"], ["star", t("Sheriffstern"), "#f7c232"], ["heart", t("Herz"), "#e23f83"], ["number", t("Rückennummer"), "#d8342f"], ["pocket", t("Brusttasche"), "#ffffff"],
    ["sale", t("Sonderangebot"), "#d8342f"], ["barcode", t("Strichcode"), "#ffffff"], ["earrings", t("Ohrringe"), "#f7c232"], ["plaster", t("Pflaster"), "#e0a878"], ["freckles", t("Sommersprossen"), "#c98a5a"], ["spot", t("Schönheitsfleck"), INK]],
  prop: [["fork", t("Gabel"), INK], ["spoon", t("Löffel"), "#dfe7eb"], ["sausage", t("Wurst"), "#c0563f"], ["ice", t("Eis"), "#ffa9c4"], ["flower", t("Blume"), "#e23f83"], ["balloon", t("Luftballon"), "#d8342f"], ["wand", t("Zauberstab"), "#f7c232"], ["microphone", t("Mikrofon"), "#dfe7eb"],
    ["flag", t("Weiße Fahne"), "#ffffff"], ["umbrella", t("Regenschirm"), "#3f7be0"], ["handbag", t("Handtasche"), "#d8342f"], ["letter", t("Brief"), "#ffffff"], ["trident", t("Mistgabel"), "#8a5433"], ["none", t("Leere Hand"), "#ffffff"]],
  back: [NONE, ["cape", t("Umhang"), "#d8342f"], ["angel", t("Engelsflügel"), "#ffffff"], ["butterfly", t("Schmetterlingsflügel"), "#c3a6ee"], ["bat", t("Fledermausflügel"), "#3c3844"]],
};
const COLOR_NAMES = { "#fff0d2": t("Creme"), "#ffd21f": t("Dosengelb"), "#ffffff": t("Weiß"), "#ffc79c": t("Pfirsich"), "#ff9c80": t("Lachs"), "#ff8a2b": t("Orange"), "#e2402f": t("Tomate"), "#b3203f": t("Kirsche"), "#ffa9c4": t("Rosa"), "#e23f83": t("Himbeere"),
  "#c3a6ee": t("Flieder"), "#7b4fa8": t("Pflaume"), "#8ccbf5": t("Himmelblau"), "#3f7be0": t("Blau"), "#2f4a80": t("Marineblau"), "#2fb5ac": t("Türkis"), "#1f7a85": t("Petrol"), "#a5e3c4": t("Minze"), "#c2dc4a": t("Limette"), "#63b34b": t("Grasgrün"),
  "#98994a": t("Olive"), "#e0c08f": t("Sand"), "#8a5433": t("Schokolade"), "#a9b4bd": t("Grau"), "#3c3844": t("Anthrazit"), [INK]: t("Tinte"), "#d8342f": t("Rot"), "#f7c232": t("Gold"), "#2f7a5a": t("Tannengrün"), "#2f1c14": t("Schwarzbraun"), "#5b3219": t("Braun"),
  "#a8502a": t("Rotbraun"), "#d8652f": t("Karotte"), "#f0c04a": t("Blond"), "#f4f1ee": t("Schlohweiß"), "#ff4f8b": t("Pink"), "#ff9db0": t("Frühstücksfleisch"), "#e58a72": t("Corned Beef"), "#c98a5a": t("Leberwurst"), "#b9cf5a": t("Abgelaufen") };
const CLOTH = ["#ffffff", INK, "#3c3844", "#a9b4bd", "#8a5433", "#d8342f", "#ff8a2b", "#f7c232", "#63b34b", "#2f7a5a", "#2fb5ac", "#8ccbf5", "#3f7be0", "#2f4a80", "#7b4fa8", "#ffa9c4", "#e23f83"];
const TINTS = ["#2f1c14", "#5b3219", "#a8502a", "#d8652f", "#f0c04a", "#e0c08f", "#a9b4bd", "#f4f1ee", "#ff4f8b", "#7b4fa8", "#3f7be0", "#63b34b"];

// Was er dazu sagt
const LINES = {
  can: [t("Frisch lackiert. Nicht anfassen."), t("Die Farbe macht mich zwei Gramm leichter.")], print: [t("Endlich ein Etikett mit Geschmack.")], tin: [t("Echtes Blech. Nur das Beste.")], meat: [t("Auf die inneren Werte kommt es an.")],
  teeth: [t("Zum Kauen reicht es."), t("Der Zahnarzt wird staunen.")], glasses: [t("Jetzt sehe ich Betrug noch schärfer."), t("Steht mir. Sag nichts.")], brows: [t("So schaue ich ab jetzt jedes Gewinnspiel an.")], lashes: [t("Einmal klimpern, und der Spam wird rot.")],
  hair: [t("Endlich Haare. Vorher war da nur Gelee."), t("Hoffentlich passt der Deckel noch zu.")], beard: [t("Kitzelt beim Kauen."), t("Da bleibt was für später hängen.")], hat: [...playful ? [t("Mit Hut ist im Dreierlei in jedem Level ein Zauber gratis.")] : [], t("Unter dem Hut ist auch nur Fleisch."), t("Steht mir. Sag nichts.")],
  top: [t("Endlich was Warmes um den Bauch."), t("Kneift ein bisschen am Falz.")], pattern: [t("Das trägt man jetzt so.")], extras: [t("Zu viel ist genau richtig."), t("Das trägt man jetzt so.")], prop: [t("Und womit esse ich jetzt?")], back: [t("Ich hebe gleich ab.")],
  dice: [t("Wer hat mich denn so angezogen?"), t("Blind in den Schrank gegriffen."), t("Das trägt man jetzt so.")], bare: [t("Nackt wie in der Fabrik.")], keep: [t("Hängt im Schrank.")], costume: [t("Wie angegossen."), t("Darin gehe ich heute Abend aus.")],
};

const SHELF = (slot, title, colors = CLOTH) => ({ slot, title, colors, shelf: PARTS[slot] });
const PAINT = (slot, title, colors, none) => ({ slot, title, colors, none });
const TABS = [
  ["costumes", t("Kostüme")],
  ["can", t("Dose"), [PAINT("can", t("Etikett"), Object.keys(CANS)), SHELF("print", t("Muster")), SHELF("tin", t("Blech")), PAINT("meat", t("Inhalt"), ["#ff9db0", "#ffc79c", "#e58a72", "#c98a5a", "#f7c232", "#b9cf5a", "#8ccbf5", "#c3a6ee", "#ffffff"])]],
  ["face", t("Gesicht"), [SHELF("teeth", t("Zähne")), SHELF("glasses", t("Brille")), PAINT("eyes", t("Augen"), ["#8ccbf5", "#3f7be0", "#2fb5ac", "#63b34b", "#8a5433", "#f7c232", "#7b4fa8", "#d8342f"], t("Schwarz")), SHELF("lashes", t("Wimpern")), PAINT("lips", t("Lippenstift"), ["#d8342f", "#b3203f", "#e23f83", "#ff4f8b", "#ff8a2b", "#8a5433", "#7b4fa8", INK], t("Ohne")), SHELF("brows", t("Augenbrauen"), TINTS),
    PAINT("cheeks", t("Wangen"), ["#ff9aa2", "#ff7d95", "#ff8a2b", "#e23f83", "#d67bc4", "#8ccbf5", "#b9cf5a"], t("Passend zur Dose"))]],
  ["hair", t("Haare"), [SHELF("hair", t("Frisur"), TINTS), SHELF("beard", t("Bart"), TINTS)]],
  ["hat", t("Hüte"), [SHELF("hat", t("Auf dem Kopf"))]],
  ["clothes", t("Kleidung"), [SHELF("top", t("Oberteil")), SHELF("pattern", t("Stoff")), PAINT("sleeves", t("Ärmel"), CLOTH, t("Wie das Oberteil")), PAINT("trousers", t("Hose"), CLOTH, t("Ohne")), PAINT("socks", t("Socken"), CLOTH, t("Ohne")),
    PAINT("shoes", t("Schuhe"), CLOTH), PAINT("gloves", t("Handschuhe"), CLOTH)]],
  ["extras", t("Extras"), [SHELF("extras", t("Zum Kombinieren"))]],
  ["things", t("Zubehör"), [SHELF("prop", t("In der Hand")), SHELF("back", t("Auf dem Rücken"))]],
  ["photo", t("Foto")],
];
const nameOf = (slot, part) => PARTS[slot].find(([id]) => id === part)?.[1] || "";
/** Die Farbe von der Stange. Ein Muster in der Farbe seines Stoffs sähe man nicht, das kommt dann in Weiß. */
function stockColor(slot, part) {
  const color = PARTS[slot].find(([id]) => id === part)?.[2] || TINTS[2];
  return slot === "pattern" && color === split(look.top)[1] || slot === "print" && color === (look.can || BASE.can) ? "#ffffff" : color;
}
const pick = list => list[Math.floor(Math.random() * list.length)];
const dyed = slot => !["tin", "teeth", "lashes"].includes(slot);
/** Ein Teil, wie es auf der Feier in der Auslage liegt */
export const sample = (slot, part) => ({ name: nameOf(slot, part), value: dyed(slot) ? part + (PARTS[slot].find(([id]) => id === part)?.[2] || TINTS[2]) : part });
/** Was noch fehlt, liegt grau im Regal. Hier steht, woher man es bekommt. */
const teach = (name, lack) => { hop(); $("remark").textContent = t("{0}: Das gibt es erst zur Medaille „{1}“ ({2}).", name, lack.title, lack.deed) + (lack.far ? " " + t("Bisher: {0}.", lack.far) : ""); };

const DIE = '<path d="M4 8.500 12 4l8 4.500v7L12 20l-8-4.500z"/><path d="M4 8.500 12 13l8-4.500M12 13v7"/><path d="M12 8.500h.01M8 14h.01M16 14h.01" class="pips"/>';

// --- Zustand: was es trägt, und wie man zurückkommt ---

let look = {}, past = [], future = [], tab = "costumes", held = "", updates = [], watch = null, saving = 0, shown = 0, show = 0;
const photo = { mood: "happy", zoom: 1, circle: false, color: "#ffb1bd", size: 512 };

/** why: worüber er etwas sagt. live: Der Farbwähler wird gerade gezogen, das ist noch kein Schritt zum Rückgängigmachen. */
function wear(next, why = "", live = false) {
  next = clean(next);
  if (JSON.stringify(next) !== JSON.stringify(look)) {
    if (!live || !shown) { past = [...past.slice(-49), look]; future = []; }
    shown = live ? 1 : 0;
    look = next;
    store();
  } else if (!live) shown = 0;
  paint();
  if (!why) return;
  hop();
  remark(why);
}

let painting = 0;
function paint() {
  cancelAnimationFrame(painting);
  painting = requestAnimationFrame(() => {
    dress(look);
    for (const update of updates) update();
  });
}

function remark(why) {
  const lines = why === "prop" && ["fork", "spoon", "trident"].includes(split(look.prop || BASE.prop)[0]) ? [] : LINES[why] || [];
  if (lines.length) $("remark").textContent = pick(lines);
}

/** Gespeichert wird von selbst, kurz nachdem Ruhe eingekehrt ist */
function store() {
  clearTimeout(saving);
  saving = setTimeout(flush, 700);
}
async function flush() {
  clearTimeout(saving);
  if (!saving) return;
  saving = 0;
  try {
    await save(look);
  } catch (error) {
    complain(error);
  }
}

export async function save(next) {
  state.settings.dieter = await api("dieter", { on: next });
  await portrait(next);
}

/** Ein kleines Bild für den Wochenbericht, denn der Filter selbst kann nicht zeichnen. Angezogen ist es auch ohne, misslingt es, kommt der Bericht ohne Bild. */
export async function portrait(worn) {
  if (!Object.keys(worn).length) return;
  try {
    const bytes = new Uint8Array(await (await pixels(picture(worn, { zoom: .85, size: 288 }), 288)).arrayBuffer());
    await api("dieter", { photo: btoa(String.fromCharCode(...bytes)) });
    state.settings.dieter.photo = true;
  } catch { /* beim nächsten Laden der Seite noch einmal */ }
}

function step(from, to) {
  if (!from.length) return;
  to.push(look);
  look = from.pop();
  store();
  paint();
}

// --- Die Umkleide aufbauen und abräumen ---

export function enter() {
  if ($("mirror")) return;
  look = clean(state.settings.dieter.on);
  past = [];
  future = [];
  watch = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) target.toggleAttribute("data-near", isIntersecting);
    sketchShelves();
  }, { rootMargin: "120px" });
  const tool = (icon, label, click, more = {}) => el("span", {}, el("button", { type: "button", className: "tool", title: label, "aria-label": label, on: { click }, ...more }, graft(svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }), icon)),
    el("span", { textContent: label, "aria-hidden": "true" }));
  $("view-umkleide").replaceChildren(
    el("h1", { textContent: t("Umkleide") }),
    el("div", { className: "closet" },
      el("div", { className: "booth" },
        el("div", { className: "frame" }, el("button", { id: "mirror", type: "button", "aria-label": t("Dieter anstupsen"), on: { click: () => { hop(); $("remark").textContent = t("He! Ich ziehe mich gerade um."); } } })),
        nameplate(),
        el("p", { id: "remark", role: "status", textContent: greeting() }),
        el("div", { className: "tools" },
          tool(DIE, t("Würfeln"), () => { wear(surprise(), "dice"); }),
          tool('<path d="M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3"/>', t("Zurück"), () => step(past, future), { id: "undo" }),
          tool('<path d="M15 5l5 5-5 5M20 10H10a5 5 0 0 0 0 10h3"/>', t("Vor"), () => step(future, past), { id: "redo" }),
          tool('<path d="M7 3v7a2 2 0 0 0 4 0V3M9 3v18M17 3c-3 2-3 8 0 10v8"/>', t("Füttern"), async () => { const line = await feed(); if (line && $("remark")) $("remark").textContent = line; }),
          tool('<path d="M12 8a2 2 0 1 1 2-2c0 1.500-2 1.500-2 3.500L21 16c1 1 0 2-1 2H4c-1 0-2-1-1-2l9-6.500"/>', t("Ausziehen"), () => wear({}, "bare")))),
      el("div", { className: "racks" },
        el("div", { className: "tabs", role: "tablist", "aria-label": t("Regale"), on: { keydown: browse } }, ...TABS.map(([id, label]) =>
          el("button", { type: "button", role: "tab", id: "tab-" + id, "aria-controls": "rack", textContent: label, on: { click: () => open(id) } }))),
        el("div", { id: "rack", role: "tabpanel" }))));
  placeDieter("mirror");
  dress(look);
  addEventListener("keydown", hotkey);
  document.addEventListener("visibilitychange", flush);
  open(tab);
}

/** Das Schild unter dem Spiegel. Der Name steht in allen Texten der Seite, deshalb lädt sie danach neu. */
function nameplate() {
  const name = el("input", { id: "called", value: called, required: true, maxLength: 24, autocomplete: "off", spellcheck: false, "aria-label": t("Name") });
  const done = el("button", { className: "verdict", textContent: t("Taufen"), hidden: true }), ready = () => { done.hidden = name.value.trim() === called; };
  name.addEventListener("input", ready);
  return el("form", { className: "plate", on: { submit: event => {
    event.preventDefault();
    if (name.value.trim() !== called) once(done, async () => {
      await flush();
      try {
        await api("dieter", { name: name.value });
      } catch (error) {
        return complain(error);
      }
      history.replaceState({ baptized: true }, "");
      location.reload();
    });
  } } }, name, el("button", { type: "button", className: "tool", title: t("Namen auslosen"), "aria-label": t("Namen auslosen"), on: { click: () => {
    name.value = pick(state.settings.dieter.names.filter(one => ![called, name.value].includes(one)));
    $("remark").textContent = name.value === "Rainer" ? t("Rainer Zufall, angenehm.") : t("{0}? Damit kann ich leben.", name.value);
    ready();
  } } }, graft(svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }), '<path d="M4 8h16v11H4zM8 8V5h8v3M8 12.500h8M8 15.500h5"/>')), done);
}
function greeting() {
  const fresh = history.state?.baptized;
  if (fresh) history.replaceState(null, "");
  return fresh ? t("Dieter. Das klingt nach mir.") : t("Na dann: Mach mich schön.");
}

export function leave() {
  if (!$("mirror")) return;
  flush();
  curtain();
  watch.disconnect();
  watch = null;
  updates = [];
  past = future = [];
  removeEventListener("keydown", hotkey);
  document.removeEventListener("visibilitychange", flush);
  placeDieter("poke");
  $("view-umkleide").replaceChildren();
}

function hotkey(event) {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z" || event.target.matches("input:not([type=color])")) return;
  event.preventDefault();
  if (event.shiftKey) step(future, past); else step(past, future);
}

function browse(event) {
  const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
  if (!by) return;
  const next = TABS[(TABS.findIndex(([id]) => id === tab) + by + TABS.length) % TABS.length][0];
  open(next);
  $("tab-" + next).focus();
}

function open(id) {
  tab = id;
  curtain();
  for (const [one] of TABS) {
    $("tab-" + one).setAttribute("aria-selected", one === id);
    $("tab-" + one).tabIndex = one === id ? 0 : -1;
  }
  $("tab-" + id).scrollIntoView({ block: "nearest", inline: "center" });
  $("rack").setAttribute("aria-labelledby", "tab-" + id);
  watch.disconnect();
  updates = [() => { $("undo").disabled = !past.length; $("redo").disabled = !future.length; }];
  const sections = TABS.find(([one]) => one === id)[2];
  $("rack").replaceChildren(...sections ? sections.map(section) : id === "photo" ? studio() : costumes());
  for (const node of $("rack").querySelectorAll("[data-sketch]")) watch.observe(node);
  paint();
}

/** Zeichnet, was in Sichtweite ist, und räumt den Rest leer */
function sketchShelves() {
  for (const node of $("rack")?.querySelectorAll("[data-sketch]") || []) {
    const { slot, value } = node.dataset, near = node.hasAttribute("data-near");
    if (!near) { node.replaceChildren(); node.dataset.sketch = ""; continue; }
    const key = slot === "costume" ? value : [value, ...["can", "meat", "tin", "gloves", ...{ pattern: ["top", "sleeves"], top: ["sleeves"] }[slot] || []].map(one => look[one] || "")].join();
    if (node.dataset.sketch === key) continue;
    node.dataset.sketch = key;
    const [view, drawing] = slot === "costume" ? ["-30 -44 300 300", draw(JSON.parse(value), "happy")] : sketch(slot, value, look);
    node.replaceChildren(graft(svg("svg", { viewBox: view, "aria-hidden": "true" }), drawing));
  }
}

// --- Regale und Farben ---

const wornOf = slot => slot === "extras" ? ["", ""] : split(look[slot] ?? BASE[slot]);

function section({ slot, title, shelf, colors, none }) {
  const head = el("h2", { textContent: title }), what = el("span"), row = shelf && !dyed(slot) ? null : colorRow(slot, colors, none, title), node = el("section", { className: "rack" }, head, what);
  head.append(what);
  if (shelf) node.append(el("div", { className: "shelf", role: "group", "aria-label": title }, ...shelf.map(([part, label]) => item(slot, part, label))));
  if (slot === "extras") node.append(el("div", { id: "worn", className: "chips" }));
  if (row) node.append(row);
  updates.push(() => {
    const [part, color] = wornOf(slot);
    what.textContent = slot === "extras" ? "" : shelf ? nameOf(slot, part) : COLOR_NAMES[color] || (color ? t("Eigene Farbe") : none || "");
    if (row && shelf) row.hidden = slot === "extras" ? !(look.extras || []).length : !part || part === "none" || part === "threed" || slot === "prop" && part === "fork";
    node.hidden = slot === "pattern" && !look.top || slot === "sleeves" && !["long", "short"].includes(split(look.top)[0]);
  });
  return node;
}

function item(slot, part, label) {
  const button = el("button", { type: "button", className: "item", title: label, "aria-label": label, "data-sketch": "", "data-slot": slot, on: { click: () => take(slot, part) } });
  updates.push(() => {
    const extra = (look.extras || []).find(one => split(one)[0] === part), [now, color] = wornOf(slot), on = slot === "extras" ? Boolean(extra) : now === part;
    button.setAttribute("aria-pressed", on);
    const closed = !on && Boolean(lacking(slot, part));   // was es schon trägt, darf es behalten
    button.classList.toggle("locked", closed);
    if (closed) button.setAttribute("aria-disabled", "true"); else button.removeAttribute("aria-disabled");
    // Haare und Bärte liegen in der Farbe da, die er trägt, alles andere in seiner eigenen
    const hue = extra ? split(extra)[1] : on || color && ["hair", "beard", "brows"].includes(slot) ? color : slot === "brows" || slot === "beard" ? split(look.hair)[1] || TINTS[2] : stockColor(slot, part);
    button.dataset.value = part && dyed(slot) ? part + hue : part;
  });
  updates.push(sketchSoon);
  return button;
}
let sketching = 0;
const sketchSoon = () => { cancelAnimationFrame(sketching); sketching = requestAnimationFrame(sketchShelves); };

/** Ohne die Teile, die es noch nicht gibt, etwa aus einem fremden Schnittmuster */
function allowed(next) {
  const fits = (slot, one) => !lacking(slot, split(one)[0]) || [look[slot]].flat().some(worn => split(worn)[0] === split(one)[0]);
  return Object.fromEntries(Object.entries(next).map(([slot, one]) => [slot, Array.isArray(one) ? one.filter(each => fits(slot, each)) : one]).filter(([slot, one]) => Array.isArray(one) || fits(slot, one)));
}

function take(slot, part) {
  const lack = part && lacking(slot, part);
  if (lack && ![look[slot]].flat().some(worn => split(worn)[0] === part)) return teach(nameOf(slot, part), lack);
  if (slot === "extras") {
    const now = look.extras || [], on = now.some(one => split(one)[0] === part);
    if (!on && now.length >= MOST_EXTRAS) return toast(t("Mehr als {0} Extras gehen nicht.", MOST_EXTRAS), true);
    held = on ? "" : part;
    return wear({ ...look, extras: on ? now.filter(one => split(one)[0] !== part) : [...now, part + stockColor(slot, part)] }, on ? "" : "extras");
  }
  const [now, color] = wornOf(slot), next = { ...look };
  if (!part) delete next[slot];
  else if (!dyed(slot)) next[slot] = part;
  else {
    // Eine selbst gewählte Farbe bleibt, die von der Stange wechselt mit dem Teil
    const own = color && color !== stockColor(slot, now), hairy = ["hair", "beard", "brows"].includes(slot);
    next[slot] = part + (hairy ? color || split(look.hair)[1] || split(look.beard)[1] || TINTS[2] : own && now !== "none" && part !== "fork" ? color : stockColor(slot, part));
  }
  wear(next, part ? slot : "");
}

function tint(slot, color, live) {
  const next = { ...look };
  if (slot === "extras") next.extras = (look.extras || []).map(one => split(one)[0] === held ? held + color : one);
  else if (PARTS[slot]) {
    const [part, before] = wornOf(slot);
    next[slot] = part + color;
    if (slot === "hair") for (const same of ["beard", "brows"]) if (look[same] && split(look[same])[1] === before) next[same] = split(look[same])[0] + color;   // der Bart färbt mit
  } else if (color) next[slot] = color; else delete next[slot];
  wear(next, live || !["can", "meat"].includes(slot) ? "" : slot, live);
}

function colorRow(slot, colors, none, title) {
  const swatch = (color, label) => {
    const button = el("button", { type: "button", className: "swatch" + (color ? "" : " none"), title: label, "aria-label": label, on: { click: () => tint(slot, color) } });
    if (color) button.style.background = color;
    return button;
  };
  const own = el("input", { type: "color", "aria-label": t("Eigene Farbe auswählen"), title: t("Eigene Farbe auswählen"), on: { input: () => tint(slot, own.value, true), change: () => { shown = 0; paint(); } } });
  const buttons = [...none ? [swatch("", none)] : [], ...colors.map(color => swatch(color, COLOR_NAMES[color] || color))], row = el("div", { className: "swatches", role: "group", "aria-label": t("Farbe: {0}", title) }, ...buttons, own);
  updates.push(() => {
    if (slot === "extras") chips();
    const color = slot === "extras" ? split((look.extras || []).find(one => split(one)[0] === held))[1] : wornOf(slot)[1];
    const shade = color || (slot === "cheeks" ? cheeksOf(look.can || BASE.can) : INK);
    for (const button of buttons) button.setAttribute("aria-pressed", button.classList.contains("none") ? !color : button.title === (COLOR_NAMES[color] || color));
    own.classList.toggle("on", Boolean(color) && !buttons.some(button => button.getAttribute("aria-pressed") === "true"));
    if (own.value !== shade) own.value = shade;
  });
  return row;
}

/** Die getragenen Extras: Für welches gilt die Farbe darunter? */
function chips() {
  const worn = (look.extras || []).map(split);
  if (!worn.some(([part]) => part === held)) held = worn.at(-1)?.[0] || "";
  const box = $("worn"), key = JSON.stringify([worn, held]);
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  const focus = box.contains(document.activeElement);
  box.replaceChildren(...worn.map(([part, color]) => {
    const dot = el("i");
    dot.style.background = color;
    return el("button", { type: "button", className: "chip", "aria-pressed": part === held, on: { click: () => { held = part; paint(); } } }, dot, nameOf("extras", part));
  }));
  if (focus) box.querySelector("[aria-pressed=true]")?.focus();
}

/** Ein zufälliges Kostüm, das halbwegs zusammenpasst: wenige Farben, nicht alles auf einmal, und nur, was es schon gibt */
function surprise() {
  const maybe = part => Math.random() < part, there = slot => PARTS[slot].filter(([part]) => part && part !== "none" && !lacking(slot, part)).map(([part]) => part);
  const [one, two] = [pick(CLOTH), pick(CLOTH)], hue = pick(TINTS), out = { can: pick(Object.keys(CANS)) };
  /** colors: eine davon, "" ist die von der Stange */
  const put = (slot, chance, ...colors) => {
    const part = maybe(chance) && pick(there(slot));
    if (part) out[slot] = part + (dyed(slot) ? pick(colors) || stockColor(slot, part) : "");
  };
  put("teeth", 1);
  put("hair", .7, hue);
  put("beard", .3, hue);
  put("brows", .25, hue);
  put("hat", out.hair ? .3 : .75, "", one);
  put("glasses", .35, "");
  if (maybe(.55)) put("top", 1, one);
  if (out.top) put("pattern", .6, two); else put("print", .35, two);
  if (maybe(.25)) out.trousers = two;
  if (maybe(.3)) out.shoes = two;
  if (maybe(.15)) out.gloves = two;
  if (maybe(.2)) out.eyes = pick(["#3f7be0", "#63b34b", "#8a5433", "#2fb5ac"]);
  if (maybe(.2)) out.lips = pick(["#d8342f", "#e23f83", "#7b4fa8"]);
  put("lashes", .2);
  put("tin", .2);
  put("back", .15, "", two);
  put("prop", .5, "");
  out.extras = there("extras").map(part => [Math.random(), part + stockColor("extras", part)]).sort((a, b) => a[0] - b[0]).slice(0, pick([0, 1, 1, 2])).map(([, extra]) => extra);
  return out;
}

// --- Kostüme aufheben ---

const own = () => state.settings.dieter.looks;
let selected = "";

async function closetRequest(body, line) {
  try {
    state.settings.dieter = await api("dieter", body);
    if (!$("remark")) return true;
    if (line) $("remark").textContent = line;
    open("costumes");
    return true;
  } catch (error) {
    complain(error);
    return false;
  }
}

function costumes() {
  const worn = JSON.stringify(look), card = (name, value, choose) => {
    const plain = JSON.stringify(clean(value)), picture = el("span", { className: "item", "data-sketch": "", "data-slot": "costume", "data-value": plain });
    const button = el("button", { type: "button", className: "costume", on: { click: () => { choose(); wear(value, "costume"); } } }, picture, el("span", { textContent: name }));
    updates.push(() => button.setAttribute("aria-pressed", JSON.stringify(look) === plain));
    return button;
  };
  /** Von der Stange gibt es ein Kostüm erst zur Medaille. Bis dahin sieht man nur den Umriss. */
  const hung = ([id, value]) => {
    const lack = missing(id);
    if (!lack) return card(NAMES[id][0], value, () => { selected = ""; });
    return el("button", { type: "button", className: "costume locked", "aria-disabled": "true", on: { click: () => teach(NAMES[id][0], lack) } },
      el("span", { className: "item", "data-sketch": "", "data-slot": "costume", "data-value": JSON.stringify(clean(value)) }), el("span", { textContent: NAMES[id][0] }), lack.far ? el("small", { textContent: lack.far }) : null);
  };
  selected = own().find(([, value]) => JSON.stringify(clean(value)) === worn)?.[0] || (own().some(([name]) => name === selected) ? selected : "");
  const name = el("input", { id: "costume-name", required: true, maxLength: 40, autocomplete: "off", placeholder: t("Dieter am Sonntag"), "aria-label": t("Name des Kostüms") });
  const keep = el("form", { className: "keep", on: { submit: event => {
    event.preventDefault();
    const title = name.value.trim().replace(/\s+/g, " ");
    once(event.submitter || name, async () => {
      if (own().some(([one]) => one === title) && !await ask(t("„{0}“ ersetzen?", title), t("Unter diesem Namen hängt schon ein Kostüm im Schrank."), t("Ersetzen"), true)) return;
      selected = title;
      await closetRequest({ keep: title, look }, pick(LINES.keep));
    });
  } } }, el("label", { textContent: t("Dieses Kostüm aufheben als"), htmlFor: "costume-name" }), name, el("button", { className: "solid", textContent: t("In den Schrank") }));
  const manage = el("div", { className: "chips" });
  const drawManage = () => {
    manage.hidden = !selected;
    if (!selected || manage.dataset.name === selected) return;
    manage.dataset.name = selected;
    const now = selected, rename = el("input", { value: now, maxLength: 40, required: true, autocomplete: "off", "aria-label": t("Neuer Name") });
    manage.replaceChildren(el("strong", { textContent: now }),
      el("button", { type: "button", className: "verdict", textContent: t("Mit dem jetzigen ersetzen"), on: { click: event => once(event.target, () => closetRequest({ keep: now, look }, pick(LINES.keep))) } }),
      el("form", { on: { submit: event => { event.preventDefault(); selected = rename.value.trim(); closetRequest({ rename: now, to: rename.value }).then(done => { if (!done) selected = now; }); } } }, rename, el("button", { className: "verdict", textContent: t("Umbenennen") })),
      el("button", { type: "button", className: "verdict", textContent: t("Wegwerfen"), on: { click: async () => { if (await ask(t("„{0}“ wegwerfen?", now), t("Das Kostüm verschwindet aus dem Schrank. Was Dieter gerade trägt, bleibt an."), t("Wegwerfen"), true)) { selected = ""; closetRequest({ drop: now }); } } } }));
  };
  updates.push(drawManage);
  const pattern = el("input", { autocomplete: "off", spellcheck: false, placeholder: t("Schnittmuster hier einfügen"), "aria-label": t("Schnittmuster hier einfügen"), on: { input: () => {
    const found = unfold(pattern.value);
    if (!found) return pattern.value.trim() && toast(t("Das ist kein Schnittmuster."), true);
    pattern.value = "";
    const fits = allowed(found), whole = JSON.stringify(fits) === JSON.stringify(found);
    wear(fits, "costume");
    if (!whole) $("remark").textContent = t("Ein paar Teile davon habe ich mir noch nicht verdient.");
  } } });
  const code = el("input", { readOnly: true, "aria-label": t("Schnittmuster von diesem Kostüm"), on: { focus: () => code.select() } });
  updates.push(() => { code.value = fold(look); });
  return [
    el("section", { className: "rack" }, el("h2", { textContent: t("Dein Schrank") }), keep, own().length ? el("div", { className: "shelf wide" }, ...own().map(([title, value]) => card(title, value, () => { selected = title; }))) :
      el("p", { className: "help", textContent: t("Noch leer. Zieh Dieter an und häng das Ergebnis hier auf.") }), manage),
    el("section", { className: "rack" }, el("h2", { textContent: t("Von der Stange") }), el("p", { className: "help" }, t("Zu jeder Medaille gibt es ein fertiges Kostüm und neue Einzelteile. Davon sind {0} von {1} da, die Farben sind alle frei.", ...stock()), " ", el("a", { href: "#medaillen", textContent: t("Medaillen ansehen") })),
      el("div", { className: "shelf wide" }, ...Object.entries(COSTUMES).map(hung)),
      el("button", { type: "button", className: "plain", textContent: t("Modenschau"), on: { click: event => runway(event.target) } })),
    el("details", { className: "rack" }, el("summary", { textContent: t("Schnittmuster tauschen") }), el("p", { className: "help", textContent: t("Diese Zeile enthält das ganze Kostüm. Schick sie an andere, die auch so eine Dose haben, oder füge eine ein.") }), code, pattern),
  ];
}

/** Wie viele Einzelteile es gibt, und wie viele davon schon zu haben sind */
function stock() {
  const all = Object.entries(PARTS).flatMap(([slot, shelf]) => shelf.filter(([part]) => part && part !== "none").map(([part]) => [slot, part]));
  return [all.filter(one => !lacking(...one)).length, all.length];
}

/** Schluss mit der Modenschau: Es trägt wieder, was gewählt ist */
function curtain() {
  if (!show) return;
  clearInterval(show);
  show = 0;
  dress(look);
}

/** Führt alle Kostüme einmal vor, die schon zu haben sind. Gespeichert wird dabei nichts. */
function runway(button) {
  const stop = () => { curtain(); button.textContent = t("Modenschau"); };
  if (show) return stop();
  const all = [...own().map(([, value]) => value), ...Object.entries(COSTUMES).filter(([id]) => !missing(id)).map(([, value]) => value)];
  button.textContent = t("Schluss jetzt");
  show = setInterval(() => {
    const next = all.shift();
    if (!next || !$("mirror")) return stop();
    dress(clean(next));
    hop();
  }, 1300);
}

// Ein Kostüm als Zeile zum Verschicken: dieselben kurzen Wörter, nur verpackt
const fold = value => "dieter:" + Object.entries(clean(value)).map(([slot, one]) => slot + "=" + (Array.isArray(one) ? one.join("+") : one).replaceAll("#", ".")).join(",");
function unfold(text) {
  const found = text.trim().match(/^dieter:([a-z0-9.=,+]*)$/);
  if (!found) return null;
  return clean(Object.fromEntries(found[1].split(",").filter(Boolean).map(pair => pair.split("=")).filter(([, value]) => value).map(([slot, value]) =>
    [slot, slot === "extras" ? value.replaceAll(".", "#").split("+") : value.replaceAll(".", "#")])));
}

// --- Das Fotostudio ---

const MOODS = [["happy", t("Fröhlich")], ["laugh", t("Lachend")], ["wink", t("Zwinkernd")], ["hungry", t("Hungrig")], ["sniff", t("Gelassen")], ["learn", t("Schlau")], ["sick", t("Übel")]];
const WALLS = ["#ffb1bd", "#fff0d2", "#ffd21f", "#ff9c80", "#a5e3c4", "#8ccbf5", "#c3a6ee", "#ffffff", "#2f4a80", INK];

function studio() {
  const sheet = el("div", { className: "print" }), redraw = () => { sheet.classList.toggle("bare", !photo.color); sheet.replaceChildren(...graft(el("div"), picture(look, { ...photo, size: 300 })).childNodes); };
  const choice = (label, key, options) => el("div", { className: "choices", role: "radiogroup", "aria-label": label }, ...options.map(([value, text]) =>
    el("label", {}, el("input", { type: "radio", name: "photo-" + key, checked: photo[key] === value, on: { change: () => { photo[key] = value; redraw(); } } }), text)));
  const zoom = el("input", { type: "range", min: 0, max: 1, step: .02, value: photo.zoom, "aria-label": t("Ausschnitt"), on: { input: () => { photo.zoom = Number(zoom.value); redraw(); } } });
  const wall = el("div", { className: "swatches", role: "group", "aria-label": t("Hintergrund") }), background = color => { photo.color = color; mark(); redraw(); };
  const custom = el("input", { type: "color", value: photo.color || "#ffb1bd", "aria-label": t("Eigene Farbe auswählen"), title: t("Eigene Farbe auswählen"), on: { input: () => background(custom.value) } });
  const mark = () => { for (const button of wall.querySelectorAll("button")) button.setAttribute("aria-pressed", button.dataset.color === photo.color); custom.classList.toggle("on", Boolean(photo.color) && !WALLS.includes(photo.color)); };
  wall.append(...["", ...WALLS].map(color => {
    const button = el("button", { type: "button", className: "swatch" + (color ? "" : " none"), "aria-label": color ? COLOR_NAMES[color] || t("Rosa") : t("Durchsichtig"), title: color ? COLOR_NAMES[color] || t("Rosa") : t("Durchsichtig"), "data-color": color, on: { click: () => background(color) } });
    if (color) button.style.background = color;
    return button;
  }), custom);
  mark();
  updates.push(redraw);
  const size = el("select", { "aria-label": t("Größe"), on: { change: () => { photo.size = Number(size.value); } } }, ...[256, 512, 1024, 2048].map(n => el("option", { value: n, textContent: `${n} × ${n}`, selected: n === photo.size })));
  const take = kind => event => once(event.currentTarget, () => develop(kind).catch(() => toast(t("Das Bild ließ sich nicht entwickeln."), true)));
  return [el("section", { className: "rack studio" }, el("h2", { textContent: t("Bitte recht freundlich") }), sheet,
    el("div", { className: "knobs" },
      el("p", { className: "help", textContent: t("Ein Bild von Dieter zum Mitnehmen, etwa als Avatar für den Chat.") }),
      el("h3", { textContent: t("Miene") }), choice(t("Miene"), "mood", MOODS),
      el("h3", { textContent: t("Ausschnitt") }), el("label", { className: "zoom" }, el("span", { textContent: t("nur das Gesicht") }), zoom, el("span", { textContent: t("die ganze Dose") })),
      el("h3", { textContent: t("Form") }), choice(t("Form"), "circle", [[false, t("Quadrat")], [true, t("Kreis")]]),
      el("h3", { textContent: t("Hintergrund") }), wall,
      el("div", { className: "actions" }, el("button", { type: "button", className: "solid", textContent: t("Bild herunterladen"), on: { click: take("png") } }), size, el("button", { type: "button", className: "verdict", textContent: t("Als SVG"), on: { click: take("svg") } }))))];
}

async function pixels(drawing, size) {
  const image = new Image(), canvas = el("canvas", { width: size, height: size }), url = URL.createObjectURL(new Blob([drawing], { type: "image/svg+xml" }));
  try {
    image.src = url;
    await image.decode();
    canvas.getContext("2d").drawImage(image, 0, 0, size, size);
    return await new Promise(done => canvas.toBlob(done, "image/png"));
  } finally {
    canvas.width = canvas.height = 0;   // gibt die Pixel sofort frei
    URL.revokeObjectURL(url);
  }
}

/** Aus der Zeichnung wird erst jetzt ein Bild, und davon bleibt nichts im Speicher liegen */
async function develop(kind) {
  const vector = new Blob([picture(look, photo)], { type: "image/svg+xml" }), urls = [URL.createObjectURL(vector)];
  try {
    if (kind === "png") {
      urls.push(URL.createObjectURL(await pixels(picture(look, photo), photo.size)));
    }
    const name = `${called} ${selected}`.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "spamdizzle", link = el("a", { href: urls.at(-1), download: `${name}.${kind}` });
    document.body.append(link);
    link.click();
    link.remove();
    $("remark").textContent = t("Schöner wird es nicht. Und das ist ein Kompliment.");
  } finally {
    setTimeout(() => urls.forEach(url => URL.revokeObjectURL(url)), 20000);   // manche Browser holen es sich erst nach einer Rückfrage
  }
}
