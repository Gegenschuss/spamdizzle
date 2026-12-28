// Eine Bühne aus Pappe für test_play.mjs: gerade so viel Browser, dass game.js läuft, mit eigener Uhr und einem nachgestellten Server
import { mkdirSync, readFileSync, mkdtempSync, readdirSync, rmSync, appendFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const errors = [];
process.on("unhandledRejection", e => { errors.push("unhandledRejection: " + (e?.stack || e)); });
const realImmediate = setImmediate;
/** Solange noch ein Modul nachlädt, steht die Uhr. Sonst hinge es am Tempo des Rechners, was wann passiert. */
let loading = 0;
globalThis.loads = async module => { loading++; try { return await module; } finally { loading--; } };
export const flush = async (n = 3) => { for (let i = 0; i < n || loading; i++) await new Promise(r => realImmediate(r)); };

class Style { setProperty(k, v) { this[k] = v; } }
class Events {
  constructor() { this.handlers = {}; }
  addEventListener(n, f) { (this.handlers[n] ??= []).push(f); }
  removeEventListener(n, f) { this.handlers[n] = (this.handlers[n] || []).filter(x => x !== f); }
  dispatchEvent(e) { for (const f of [...this.handlers[e.type] || []]) f.call(this, e); return true; }
  fire(type, more = {}) { const event = { type, target: this, preventDefault() {}, ...more }; this["on" + type]?.(event); return this.dispatchEvent(event); }
}
const strict = image => { if (!image || !(image.width > 0) || !(image.height > 0)) throw new Error("drawImage mit " + (image ? `${image.width}x${image.height}` : image)); };
const paper = canvas => new Proxy({ canvas }, { get: (o, k) => k in o ? o[k] : k === "drawImage" ? strict : k === "measureText" ? () => ({ width: 300 }) : /^create/.test(k) ? () => ({ addColorStop() {} }) : () => {}, set: (o, k, v) => { o[k] = v; return true; } });
export class Node extends Events {
  constructor(tag) { super(); this.tag = tag; this.childNodes = []; this.parentNode = null; this.attrs = {}; this.dataset = {}; this.style = new Style(); this.className = ""; this.hidden = false; this.title = ""; this.id = ""; this.type = ""; this.disabled = false; this.tabIndex = 0; this.checked = false; this.value = ""; this.href = ""; this.rel = ""; this.text = null; this.width = 0; this.height = 0; this.scrollTop = 0; this.scrollHeight = 0; this.open = false;
    const self = this, list = () => self.className.split(/\s+/).filter(Boolean);
    this.classList = { add: (...n) => { self.className = [...new Set([...list(), ...n])].join(" "); }, remove: (...n) => { self.className = list().filter(x => !n.includes(x)).join(" "); }, contains: n => list().includes(n), toggle(n, on = !list().includes(n)) { on ? this.add(n) : this.remove(n); return on; } }; }
  get children() { return this.childNodes.filter(c => c instanceof Node); }
  get firstChild() { return this.childNodes[0] || null; }
  get lastChild() { return this.childNodes.at(-1) || null; }
  get options() { return this.children; }
  append(...nodes) { for (const n of nodes) { if (n instanceof Node) { n.remove(); n.parentNode = this; } this.childNodes.push(n); } }
  remove() { if (this.parentNode) { this.parentNode.childNodes = this.parentNode.childNodes.filter(c => c !== this); this.parentNode = null; if (document.activeElement && this.contains(document.activeElement)) document.activeElement = document.body; } }
  replaceChildren(...nodes) { for (const c of this.children) { c.parentNode = null; if (document.activeElement && c.contains(document.activeElement)) document.activeElement = document.body; } this.childNodes = []; this.append(...nodes); }
  contains(n) { for (; n; n = n.parentNode) if (n === this) return true; return false; }
  get isConnected() { return document.documentElement.contains(this); }
  cloneNode() { const twin = new Node(this.tag); Object.assign(twin, { className: this.className, title: this.title, attrs: { ...this.attrs }, dataset: { ...this.dataset } }); twin.append(...this.childNodes.map(c => c instanceof Node ? c.cloneNode() : c)); return twin; }
  get textContent() { return this.childNodes.map(c => c instanceof Node ? c.textContent : String(c)).join(""); }
  set textContent(v) { this.replaceChildren(...v === "" ? [] : [String(v)]); }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k.startsWith("data-")) this.dataset[k.slice(5)] = String(v); if (k === "id") this.id = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  shown() { for (let n = this; n; n = n.parentNode) if (n.hidden) return false; return this.isConnected; }
  getBoundingClientRect() { if (!this.shown()) return { left: 0, top: 0, width: 0, height: 0 }; return this.id === "field" ? { left: 100, top: 50, width: 480, height: 480 } : { left: 10, top: 10, width: 40, height: 40 }; }
  focus() { if (this.shown()) document.activeElement = this; }
  animate() {}
  select() {}
  setPointerCapture() {}
  scrollIntoView() {}
  replaceWith(node) { const { parentNode } = this, at = parentNode.childNodes.indexOf(this); node.remove(); parentNode.childNodes[at] = node; node.parentNode = parentNode; this.parentNode = null; }
  getContext() { return this.ctx ??= paper(this); }
  *all() { for (const c of this.children) { yield c; yield* c.all(); } }
  is(one) { const m = /^([a-z0-9]*)((?:[.#][\w-]+|\[\w+\])*)$/i.exec(one.trim()); if (!m) return false; return (!m[1] || m[1] === this.tag) && (m[2].match(/[.#][\w-]+|\[\w+\]/g) || []).every(p => p[0] === "." ? this.classList.contains(p.slice(1)) : p[0] === "#" ? this.id === p.slice(1) : Boolean(this[p.slice(1, -1)])); }
  /** Auch „.a .b“: selbst .b und irgendwo darüber .a */
  matches(s) { return s.split(",").some(x => { const [last, ...above] = x.trim().split(/ +(?![^[]*\])/).reverse(); return this.is(last) && (!above.length || Boolean(this.parentNode?.closest?.(above.reverse().join(" ")))); }); }
  querySelector(s) { for (const n of this.all()) if (n.matches(s)) return n; return null; }
  querySelectorAll(s) { return [...this.all()].filter(n => n.matches(s)); }
  closest(s) { for (let n = this; n; n = n.parentNode) if (n.matches?.(s)) return n; return null; }
  click() { if (!this.disabled) this.fire("click"); }
  showModal() { this.open = true; }
  close() { if (this.open) { this.open = false; queueMicrotask(() => this.fire("close")); } }
}
class Doc extends Node {
  constructor() { super("#document"); this.hidden = false; this.documentElement = new Node("html"); this.head = new Node("head"); this.body = new Node("body"); this.documentElement.append(this.head, this.body); this.documentElement.lang = "de"; this.childNodes = [this.documentElement]; }
  createElement(t) { return new Node(t); }
  createElementNS(_, t) { return new Node(t); }
  importNode(n) { return n; }
  getElementById(id) { for (const n of this.documentElement.all()) if (n.id === id) return n; return null; }
}
const G = globalThis;
const later = { all: [], id: 0, live: new Set() };
export const clock = { now: 1000 };
Object.defineProperty(G, "performance", { value: { now: () => clock.now }, configurable: true });
G.setTimeout = (f, ms = 0, ...a) => { later.all.push({ id: ++later.id, at: clock.now + ms, f: () => f(...a) }); return later.id; };
G.setInterval = (f, ms) => { const id = ++later.id, again = () => { f(); if (later.live.has(id)) later.all.push({ id, at: clock.now + ms, f: again }); }; later.live.add(id); later.all.push({ id, at: clock.now + ms, f: again }); return id; };
G.clearTimeout = G.clearInterval = id => { later.all = later.all.filter(o => o.id !== id); later.live.delete(id); };
export const intervals = () => later.live.size;
let frames = [];
G.requestAnimationFrame = f => { frames.push({ id: ++later.id, f }); return later.id; };
G.cancelAnimationFrame = id => { frames = frames.filter(o => o.id !== id); };
export const waitingFrames = () => frames.length;
/** Lässt die Uhr laufen, ein Bild alle step ms */
let laps = 0;
export async function run(ms, step = 33) {
  for (const end = clock.now + ms; clock.now < end;) {
    if (++laps > 1e6) throw new Error("Das hört nicht auf");   // lieber ein Fehler als ein Test, der ewig wartet
    clock.now += step;
    for (const one of later.all.filter(o => o.at <= clock.now)) { later.all = later.all.filter(o => o !== one); one.f(); }
    if (!document.hidden) { const now = frames; frames = []; for (const { f } of now) f(clock.now); }
    await flush(1);
  }
}
const win = new Events();
G.addEventListener = win.addEventListener.bind(win); G.removeEventListener = win.removeEventListener.bind(win); G.dispatchEvent = win.dispatchEvent.bind(win);
export const windowListeners = () => Object.values(win.handlers).flat().length + Object.values(document.handlers).flat().length;
export const fireWindow = (t, m) => win.fire(t, m);
G.innerWidth = 1400; G.innerHeight = 900; G.devicePixelRatio = 1;
G.location = { hash: "#spiel", reload() { server.reloads++; } };
G.history = { state: null, replaceState(s) { this.state = s; } };
G.matchMedia = () => ({ matches: false, addEventListener() {} });
G.Path2D = class {};
G.DOMParser = class { parseFromString() { return { documentElement: new Node("svg") }; } };
G.Blob ??= class {};
G.Image = class { constructor() { this.width = this.height = 100; } async decode() {} };
export const server = {};
const reply = (status, data) => ({ ok: status < 400, status, json: async () => data });
/** Wie Site.game und Site.play: jeder Zugang sein eigener Stand, und gespeichert wird nur, was auf dem neuesten beruht */
G.fetch = (url, options = {}) => new Promise((done, failed) => {
  const post = options.method === "POST", { who, fail } = server, body = post ? JSON.parse(options.body) : null;
  if (fail) return fail === "net" ? failed(new TypeError("net")) : done(reply(fail, { error: "Fehler" }));
  const answer = () => {
    if (url !== "/api/game") return done(reply(200, {}));
    const tins = server.tins ??= {}, last = tins[who] || 0, tin = body?.pick ?? body?.drop ?? body?.tin ?? last, name = n => n ? `${who}#${n + 1}` : who;
    const shown = () => { const n = tins[who] || 0; return done(reply(200, structuredClone({ ...server.games[name(n)], who, open: Boolean(server.open[who]), tin: n, tins: [0, 1, 2].map(n => { const one = server.games[name(n)]; return one?.level ? [one.level, [...one.stars].reduce((all, star) => all + Number(star), 0), one.day, [...one.stars].filter(star => star === "3").length, (one.lore || []).length, one.mails.length, one.best[0]?.[0] || 0, one.ways, one.endless] : null; }) }))); };
    if (!post) return shown();
    if ("open" in body && !("level" in body)) { if (body.who === who) server.open[who] = body.open; return shown(); }
    if ("pick" in body || "drop" in body) {
      if (body.who === who) { if ("drop" in body) server.games[name(tin)] = { rev: (Math.floor((server.games[name(tin)]?.rev || 0) / 1e6) + 1) * 1e6 }; else tins[who] = tin; }
      return shown();
    }
    const stand = server.games[name(tin)] || {}, rev = stand.rev || 0;
    if (body.who !== who || body.rev !== rev) return done(reply(409, { error: "Inzwischen wurde anderswo gespielt." }));
    tins[who] = tin;
    const { mark, ...kept } = body;
    server.games[name(tin)] = { ...kept, rev: rev + 1, marks: [...stand.marks || [], mark].slice(-12) };
    if (server.lost) { server.lost--; return failed(new TypeError("net")); }   // gespeichert, aber die Antwort kommt nicht an
    done(reply(200, { rev: rev + 1 }));
  };
  const wait = server.delay[post ? "post" : "get"];
  if (wait) setTimeout(answer, wait); else answer();
});
console.error = (...a) => { errors.push("console.error: " + a.map(x => x?.stack || x).join(" ")); };
export const $ = id => document.getElementById(id);
export const byText = (text, root = document.body) => [...root.all()].filter(n => n.tag === "button" && n.textContent === text && n.shown()).at(-1);
export const card = () => document.body.querySelector(".card");
/** Die Szene, die gerade läuft, und ein Klick darauf */
export const stage = () => document.body.querySelector(".tale");
export const onward = (skip = false) => stage().fire("click", { target: stage().querySelector(skip ? ".hurry" : ".go") });
const source = fileURLToPath(new URL("../spamdizzle/static/", import.meta.url)), temporary = mkdtempSync(join(tmpdir(), "buehne-"));
writeFileSync(join(temporary, "package.json"), '{"type": "module"}');   // sonst hält Node 18 die Kopien nicht für Module
process.on("exit", () => rmSync(temporary, { recursive: true, force: true }));
let shows = 0;
/** Alles auf Anfang, mit frisch geladenen Modulen. peek() schaut hinein, das gibt es nur in dieser Kopie. */
/** instead: Dateien, die hier etwas anderes enthalten sollen, {Name: Inhalt}. asked: Die Kapitelwahl beim Start bleibt stehen, sonst geht sie hier gleich
 * wieder zu, und es geht dort weiter, wo der Spielstand steht. */
export async function load(stand, { eaten = 0, instead = {}, asked = false } = {}) {
  laps = 0;
  const folder = join(temporary, String(++shows));
  mkdirSync(folder);
  for (const name of readdirSync(source)) if (name.endsWith(".js")) writeFileSync(join(folder, name), readFileSync(join(source, name), "utf8").replace(/\bimport\(("[^"]+")\)/g, "loads(import($1))"));
  for (const [name, text] of Object.entries(instead)) writeFileSync(join(folder, name), text);
  appendFileSync(join(folder, "game.js"), "\nexport const peek = () => ({ run, match, saved, dishes, dirty, eatMail, chat, say, closed, touch: (save = true) => { dirty = true; if (save) keep(); } });\n");
  appendFileSync(join(folder, "noise.js"), "\nexport const peek = () => ({ audio, next, playing, beat, song: Object.keys(SONGS).find(name => SONGS[name] === song) });\n");
  win.handlers = {}; later.all = []; later.live.clear(); frames = []; errors.length = 0; location.hash = "#spiel";
  Object.assign(server, { who: "", games: stand ? { "": stand } : {}, open: { "": stand?.open }, tins: {}, delay: { get: 0, post: 0 }, fail: 0, reloads: 0, overview: { total: { eaten } } });
  G.document = new Doc();
  for (const id of ["view-spiel", "poke", "beware", "say", "door", "toast", "password", "hero", "login", "app"]) { const n = new Node("div"); n.id = id; document.body.append(n); }
  const sure = new Node("dialog"); sure.id = "confirm"; document.body.append(sure);
  for (const id of ["confirm-title", "confirm-text", "confirm-yes", "confirm-no"]) { const n = new Node("button"); n.id = id; sure.append(n); }
  document.body.append(new Node("dialog"));   // liegt in index.html, geschlossen
  for (const [id, home] of [["dieter", $("poke")], ["game-style", document.head]]) { const n = new Node("i"); n.id = id; home.append(n); }
  const mouth = new Node("g"); mouth.className = "mouth-happy"; mouth.append(new Node("path")); $("dieter").append(mouth);
  const [core, dieter, game, noise, micro, story, fair] = await Promise.all(["core", "dieter", "game", "noise", "micro", "story", "fair"].map(name => import(pathToFileURL(join(folder, name + ".js")))));
  core.state.overview = server.overview;
  core.state.dots = [];
  const enter = async () => {
    const already = game.peek().run;
    await game.enter();
    for (let i = 0; i < 900 && !already && game.peek().run && game.peek().run.card.hidden && !stage(); i++) {
      const open = document.body.querySelector("dialog[open]");
      if (open?.querySelector(".poster")) { if (game.peek().saved.chapter >= 0) open.close(); return; }
      if (open) return;
      await run(1, 1);
    }
  };
  return { core, dieter, fair, game: asked ? game : { ...game, enter }, noise, micro, story, folder, peek: () => game.peek() };
}
export const pointer = (type, at, more = {}) => $("field").fire(type, { clientX: 100 + (at % 8 + .5) * 60, clientY: 50 + (Math.floor(at / 8) + .5) * 60, button: 0, pointerId: 1, ...more });
/** Ein Zug mit der Maus: zwei Klicks */
export function swap(a, b) { pointer("pointerdown", a); pointer("pointerup", a); pointer("pointerdown", b); pointer("pointerup", b); }
/** Läuft, bis nichts mehr gesperrt ist oder eine Karte liegt */
export async function settle(peek, most = 120000) {
  const end = clock.now + most;
  while (clock.now < end) { await run(33); const { run: r } = peek(); if (!r) return "weg"; if (!r.card.hidden) return "karte"; if (stage()) return "szene"; if (!r.busy) return "frei"; }
  return "HÄNGT";
}
