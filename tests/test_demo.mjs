// Der Spielstand der Demoseite: Was der Browser annimmt, muss auch der Server annehmen, und umgekehrt.
//   node test_demo.mjs ORDNER < Spielstände     -> je Spielstand true oder false
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const shelf = new Map();
let locked = false;
globalThis.localStorage = {
  getItem: key => { if (locked) throw new Error("gesperrt"); return shelf.get(key) ?? null; },
  setItem: (key, value) => { if (locked) throw new Error("gesperrt"); shelf.set(key, value); },
  removeItem: key => shelf.delete(key),
};
const saves = await import(pathToFileURL(join(process.argv[2], "saves.js")));
const stands = JSON.parse(readFileSync(0, "utf8")), [good] = stands;
const ask = body => saves.answer("game", body && JSON.stringify(body));

assert.deepEqual(ask(), [200, { rev: 0, who: "" }]);
assert.deepEqual(ask({ ...good, rev: 0, fremd: "x" }), [200, { rev: 1 }]);
assert.deepEqual(ask(), [200, { ...good, rev: 1, who: "" }]);
assert.equal(ask({ ...good, rev: 0 })[0], 409);        // ein zweiter Tab war schneller
assert.equal(ask({ ...good, moves: 100, rev: 1 })[0], 400);
assert.deepEqual(ask({ ...good, level: 8, rev: 1 }), [200, { rev: 2 }]);
saves.replace(good);                                  // aus einer Datei
assert.deepEqual([saves.kept().level, saves.kept().rev], [good.level, 3]);
for (const broken of ["kein JSON", "null", "[]", '"level"', '{"level":0}']) {
  saves.wipe();
  shelf.set("dosenrausch", broken);
  assert.deepEqual(saves.kept(), { rev: 0 }, broken);
}
assert.deepEqual(ask({ ...good, rev: 0 }), [200, { rev: 1 }]);
locked = true;                                        // der Browser speichert nichts: Dann gilt es bis zum Schließen
assert.deepEqual([ask({ ...good, level: 8, rev: 1 })[0], saves.lasting, saves.kept().level], [200, false, 8]);
assert.deepEqual(ask({ ...good, level: 9, rev: 2 }), [200, { rev: 3 }]);
assert.equal(saves.kept().level, 9);
locked = false;
assert.deepEqual([ask({ ...good, rev: 3 }), saves.lasting, saves.kept().rev], [[200, { rev: 4 }], true, 4]);
saves.wipe();
assert.deepEqual(saves.kept(), { rev: 0 });
assert.equal(saves.answer("mails")[0], 404);

console.log(JSON.stringify(stands.map(stand => !!saves.checked(stand))));
