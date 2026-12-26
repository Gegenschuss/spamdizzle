// Der Rückblick aufs Jahr: node tests/test_year.mjs. Aus test_unit.py heraus läuft das mit, wenn es node gibt.
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { load } from "./stage.mjs";

const { folder } = await load(), get = name => import(pathToFileURL(join(folder, name)));
const { pages, sums } = await get("year.js"), { grown } = await get("core.js");

const full = { days: 212, eaten: 1284, kept: 3920, night: 217, feast: 31, feastday: 20261127 }, bigs = (...a) => pages(2026, ...a).map(({ big }) => big), title = facts => pages(2026, facts).at(-1).big;

assert.deepEqual(bigs(full, ["win.example", 19]), ["2026", 1284, 31, 217, 3920, "2 Stunden", "win.example", "Buffetfräse"]);
assert.match(pages(2026, full)[2].text, /27\. November/);
// Was es nicht gab, bekommt keine Karte
assert.deepEqual(bigs({ days: 7, eaten: 10 }), ["2026", 10, "1 Minute", "Spam-Magnet"]);
assert.deepEqual(sums({ eaten: 10 }).map(([, n]) => n), ["10", "1 Minute"]);
assert.equal(sums(full).length, 4);
// Der Stapel: acht Zentimeter je Dose
for (const [eaten, tall] of [[10, "0,8 Meter, höher als ein Dackel"], [33, "2,6 Meter, höher als die meisten Zimmerdecken"], [1284, "103 Meter, höher als der Schiefe Turm von Pisa"], [2e5, "16.000 Meter, höher als der Mount Everest"]])
  assert.ok(pages(2026, { days: 9, eaten })[1].text.includes(tall), pages(2026, { days: 9, eaten })[1].text);
for (const [facts, name] of [[{ eaten: 40, night: 10, feast: 50 }, "Nachtschicht"], [{ eaten: 40, feast: 30 }, "Buffetfräse"], [{ eaten: 1000 }, "Großkantine"], [{ eaten: 50, kept: 49 }, "Spam-Magnet"], [{ eaten: 50, kept: 501 }, "Feinkost"], [{ eaten: 50, kept: 100 }, "Volle Dose"]])
  assert.equal(title({ days: 9, ...facts }), name);
assert.deepEqual([undefined, {}, { eaten: 9, days: 99 }, { eaten: 99, days: 6 }, { eaten: 10, days: 7 }].map(facts => Boolean(grown(facts))), [false, false, false, false, true]);
