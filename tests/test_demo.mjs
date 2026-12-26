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

const at = level => ({ ...good, level, ways: [level - 1, 0, 0, 0] });
const bare = { who: "", tin: 0, tins: [null, null, null] }, row = [good.level, [...good.stars].reduce((all, n) => all + Number(n), 0), good.day, [...good.stars].filter(n => n === "3").length, good.lore.length, good.mails.length, good.best[0][0], good.ways, good.endless, 2, 1, 0];
assert.deepEqual(ask(), [200, { ...bare, rev: 0 }]);
assert.deepEqual(ask({ ...good, rev: 0, fremd: "x" }), [200, { rev: 1 }]);
assert.deepEqual(ask(), [200, { ...good, ...bare, rev: 1, tins: [row, null, null] }]);
assert.equal(ask({ ...good, rev: 0 })[0], 409);        // ein zweiter Tab war schneller
assert.equal(ask({ ...good, moves: 100, rev: 1 })[0], 400);
assert.deepEqual(ask({ ...at(8), rev: 1 }), [200, { rev: 2 }]);
saves.replace(good);                                  // aus einer Datei
assert.deepEqual([saves.kept().level, saves.kept().rev], [good.level, 1e6 + 1]);   // eine andere Dose als vorher, das muss ein zweiter Tab merken
assert.equal(ask({ ...at(8), rev: 2 })[0], 409);
assert.deepEqual([ask({ ...good, rev: 1e6 + 1, mark: 5 }), ask({ ...good, rev: 1e6 + 2, mark: 6 }), ask()[1].marks, ask({ ...good, rev: 1e6 + 3, mark: "7" })[0]], [[200, { rev: 1e6 + 2 }], [200, { rev: 1e6 + 3 }], [5, 6], 400]);
for (const broken of ["kein JSON", "null", "[]", '"level"', '{"level":0}']) {
  saves.wipe();
  shelf.set("dosenrausch", broken);
  assert.deepEqual(saves.kept(), { rev: 0 }, broken);
}
assert.deepEqual(ask({ ...good, rev: 0 }), [200, { rev: 1 }]);
locked = true;                                        // der Browser speichert nichts: Dann gilt es bis zum Schließen
assert.deepEqual([ask({ ...at(8), rev: 1 })[0], saves.lasting, saves.kept().level], [200, false, 8]);
assert.deepEqual(ask({ ...at(9), rev: 2 }), [200, { rev: 3 }]);
assert.equal(saves.kept().level, 9);
locked = false;
assert.deepEqual([ask({ ...good, rev: 3 }), saves.lasting, saves.kept().rev], [[200, { rev: 4 }], true, 4]);
saves.wipe();
assert.deepEqual([saves.kept(), ask()[1].tins, ask({ ...good, rev: 4 })[0]], [{ rev: 1e6 }, [null, null, null], 409]);   // leer, und ein alter Tab kommt nicht mehr hinein
shelf.clear();
const { ways, told, endless, chapter, ...plain } = good;   // von früher, als es nur ein Spiel gab: daraus wird das erste Kapitel
shelf.set("dosenrausch", JSON.stringify({ ...plain, level: 40, stars: "321".repeat(13), fails: 2, best: [[9000, 38, 20812]], rev: 5 }));
assert.deepEqual(saves.kept(), { ...plain, level: 37, stars: "321".repeat(12), fails: [2, 0, 0, 0], best: [[9000, 36, 20812]], ways: [36, 0, 0, 0], endless: [3, 0, 0, 0], told: [0, 0, 0, 0, 0], chapter: 0, rev: 5 });
assert.equal(saves.checked(saves.chapters({ ...plain, fails: "2" })), null);
shelf.clear();
assert.equal(saves.answer("mails")[0], 404);

// Drei Dosen, jede für sich
assert.deepEqual(ask({ ...good, rev: 0 }), [200, { rev: 1 }]);
assert.deepEqual(ask({ pick: 2, who: "" }), [200, { ...bare, rev: 0, tin: 2, tins: [row, null, null] }]);
assert.deepEqual([ask({ ...at(3), tin: 1, rev: 0 }), saves.playing(), saves.kept().level], [[200, { rev: 1 }], 1, 3]);
assert.equal(ask({ ...good, rev: 1 })[0], 200);        // ohne tin ist die erste gemeint
assert.deepEqual([saves.playing(), saves.kept().level], [0, good.level]);
for (const wrong of [3, -1, "1", true, 1.5]) assert.deepEqual([ask({ pick: wrong })[0], ask({ drop: wrong })[0], ask({ ...good, tin: wrong })[0]], [400, 400, 400]);
assert.deepEqual(ask({ drop: 0, who: "" })[1].tins.map(Boolean), [false, true, false]);
locked = true;
assert.deepEqual([ask({ ...good, tin: 2, rev: 0 })[0], saves.playing(), saves.kept().level], [200, 2, good.level]);
locked = false;

console.log(JSON.stringify(stands.map(stand => !!saves.checked(stand))));
