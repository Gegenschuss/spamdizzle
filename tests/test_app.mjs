// Die App-Demo: antwortet answers.js wie web.py, und rechnet palette.js wie palette.py?
//   node test_app.mjs ORDNER < {stand, now, asks: [[Weg, Inhalt oder null]], colors: [[Farbe, Hell/Dunkel, schlicht?]]}     -> {answers, colors}
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const load = name => import(pathToFileURL(join(process.argv[2], name)));
const [{ office }, { stylesheet }] = await Promise.all([load("answers.js"), load("palette.js")]);
const { stand, now, asks, colors } = JSON.parse(readFileSync(0, "utf8")), kept = {};
const make = () => office(stand, kept, { now: () => now });
let answer = make();
const answers = asks.map(([path, body]) => {
  const [status, found] = answer(path, body === null ? undefined : JSON.stringify(body));
  answer = office(stand, Object.assign(kept, JSON.parse(JSON.stringify(kept))), { now: () => now });   // wie nach dem Neuladen: Es zählt nur, was aufgehoben wurde
  return [status, JSON.parse(JSON.stringify(found))];
});
console.log(JSON.stringify({ answers, colors: colors.map(([color, theme, serious]) => stylesheet(stand.colors[Number(serious)], color, theme, serious)) }));
