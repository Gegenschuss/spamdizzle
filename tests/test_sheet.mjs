// Der Zurück-Knopf des Telefons und Antworten, die unterwegs abreißen: node tests/test_sheet.mjs. Aus test_unit.py heraus läuft das mit, wenn es node gibt.
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { load } from "./stage.mjs";

const { folder } = await load(), { api, bare, cover, moved, narrow, squeezed, uncover } = await import(pathToFileURL(join(folder, "core.js")));

// Ein Verlauf wie im Browser: Er meldet jeden Sprung, auch den in einen anderen Bereich.
let entries = [], at = 0;
const G = globalThis, here = () => entries[at], jump = to => { at = to; G.location = { hash: here().hash }; moved(); };
G.history = {
  get state() { return here().state; }, replaceState(state) { here().state = state; },
  pushState(state) { entries = [...entries.slice(0, at + 1), { hash: here().hash, state }]; at++; }, back() { if (at) jump(at - 1); },
};
const start = (hash, width = 390) => { uncover(); G.innerWidth = width; entries = [{ hash: "", state: null }, { hash, state: null }]; at = 1; G.location = { hash }; };
const visit = hash => { entries = [...entries.slice(0, at + 1), { hash, state: null }]; jump(at + 1); };
const where = () => here().hash + (here().state?.sheet ? " Blatt" : "");

// Eine Mail: Zurück schließt sie, Schließen räumt den Eintrag weg, eine zweite legt keinen weiteren an.
let shut = 0;
const mail = () => cover(() => { shut++; uncover(); });
start("#mails"); mail(); mail();
assert.deepEqual([where(), entries.length], ["#mails Blatt", 3]);
history.back();
assert.deepEqual([where(), shut], ["#mails", 1]);
mail(); uncover();
assert.deepEqual([where(), shut], ["#mails", 1]);
// Offen und oben einen anderen Bereich gewählt: Sie geht zu, und der Weg zurück bleibt nicht an ihrem leeren Eintrag hängen.
mail(); visit("#uebersicht");
assert.equal(shut, 2);
history.back();
assert.deepEqual([where(), shut], ["#mails", 2]);

// Ein Formular mit einer Eingabe, die nicht verworfen werden soll: Gefragt wird nur dort, nie über einem anderen Bereich.
let asked = 0;
const form = () => cover(() => { asked++; form(); }, "#postfaecher");
start("#postfaecher"); form(); visit("#mails");
assert.deepEqual([asked, where()], [0, "#mails"]);
mail(); history.back();
assert.deepEqual([asked, where()], [0, "#mails"]);
history.back();
assert.deepEqual([asked, where()], [0, "#postfaecher Blatt"]);   // da liegt es noch
history.back();
assert.deepEqual([asked, where()], [1, "#postfaecher Blatt"]);
visit("#mails"); visit("#postfaecher"); form();   // über die Navigation zurück
assert.deepEqual([asked, where()], [1, "#postfaecher Blatt"]);
history.back();
assert.deepEqual([asked, where()], [2, "#postfaecher Blatt"]);

// Noch einmal Zurück, während die Frage dasteht, und dann „Abbrechen“: Im anderen Bereich legt sich nichts darüber.
let answer = null;
const careful = () => cover(() => { asked++; answer = careful; }, "#postfaecher");
asked = 0; start("#mails"); visit("#postfaecher"); careful(); history.back(); history.back(); answer();
assert.deepEqual([asked, where(), at], [1, "#mails", 1]);
visit("#postfaecher"); careful(); history.back();
assert.deepEqual([asked, where()], [2, "#postfaecher"]);
// Aus einer offenen Mail zwei Schritte auf einmal zurück zum liegen gebliebenen Formular
asked = 0; start("#postfaecher"); form(); visit("#mails"); mail(); jump(at - 2); history.back();
assert.deepEqual([asked, where()], [1, "#postfaecher Blatt"]);
// Neu geladen, und das Formular ist zu: Der übrig gebliebene Eintrag wird übersprungen, ein echter nicht.
start("#postfaecher"); entries = [...entries, { hash: "#postfaecher", state: { sheet: true } }]; at++; bare(); bare();
assert.deepEqual([where(), at], ["#postfaecher", 1]);
mail(); bare();
assert.equal(where(), "#postfaecher Blatt");

// Am Schreibtisch liegt beides nebeneinander. Wird das Fenster schmal, kommt der Eintrag dazu.
shut = 0; start("#mails", 1300); mail();
assert.deepEqual([where(), narrow()], ["#mails", false]);
G.innerWidth = 800; squeezed(); squeezed();
assert.deepEqual([where(), entries.length], ["#mails Blatt", 3]);
history.back();
assert.deepEqual([where(), shut], ["#mails", 1]);

// Dasselbe, während jemand in einem anderen Bereich ist
shut = 0; start("#mails", 1300); mail(); visit("#umkleide"); G.innerWidth = 800; squeezed(); history.back();
assert.deepEqual([where(), shut], ["#mails Blatt", 0]);
history.back();
assert.deepEqual([where(), shut], ["#mails", 1]);
// Schmal geöffnet, breit gezogen, eine andere geöffnet: Der Eintrag von vorhin gehört jetzt zu ihr.
shut = 0; start("#mails"); mail(); G.innerWidth = 1300; mail(); history.back();
assert.deepEqual([where(), shut], ["#mails", 1]);

// Reißt die Antwort in der Mitte ab, ist das keine leere, sondern gar keine.
const torn = error => { G.fetch = async () => ({ ok: true, status: 200, json: async () => { throw error; } }); return api("dots"); };
await assert.rejects(torn(Object.assign(new Error("zu spät"), { name: "TimeoutError" })), /antwortet nicht/);
await assert.rejects(torn(new TypeError("abgerissen")), /antwortet nicht/);
assert.deepEqual(await torn(new SyntaxError("kein JSON")), {});
