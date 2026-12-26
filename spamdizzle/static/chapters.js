// Die drei Kapitel. Jedes hat seine eigene Weltkarte, sein eigenes Spiel und seinen eigenen Fortschritt, und jedes lässt sich
// sofort anfangen. Wer eins geschafft hat, kann dessen Spiel endlos spielen. Sind alle drei geschafft, wird Püree daraus:
// ein einziges, langes Level, in dem ein Betrieb wächst und eine Spam-Firma nach der anderen pleitegeht. Was dort einmal
// gekauft ist, bleibt, und weitergearbeitet wird auch, wenn niemand hinsieht.
//
// Gerechnet wird mit einer durchlaufenden Nummer: 1 bis 36, 37 bis 72, 73 bis 108, im Püree steht 109 bis 120 für die zwölf
// Firmen. Zu sehen ist immer die Nummer im Kapitel. Endlos sind 1001, 1002 … im ersten, 2001 … im zweiten, 3001 … im dritten.
// Das Tagesgericht hat DISH plus den Tag: ein Level außer der Reihe, jeden Tag aus einem anderen der drei Spiele.

import { number, plural, t } from "./core.js";

export const SIZE = 36, MASH = 3, FIRMS = 12;
export const CHAPTERS = [
  { size: SIZE, game: "match", play: t("Dreierlei"), about: t("Drei gleiche in eine Reihe, und weg damit.") },
  { size: SIZE, game: "belt", play: t("Fleischbeschau"), about: t("Du bist der Filter: Spam fressen, Omas Post durchlassen.") },
  { size: SIZE, game: "cannon", play: t("Klopskanone"), about: t("Ziel, schieß und räum das Brett ab.") },
  { size: FIRMS, game: "clicker", play: t("Klickbetrug"), about: t("Zwölf Spam-Firmen, ein Betrieb, der dir gehört und bleibt. Klick sie der Reihe nach pleite.") },
];
export const LAST = SIZE * 3 + FIRMS;
const DISH = 1e5;
/** Welches Level es Montag bis Sonntag gibt, je Spiel und im Wechsel zwei: montags leicht, sonntags zäh */
const WEEK = [
  [[7, 8], [9, 10], [11, 14], [16, 13], [17, 20], [22, 25], [29, 33]],
  [[7, 8], [9, 10], [11, 13], [15, 16], [18, 20], [23, 26], [31, 34]],
  [[7, 8], [9, 10], [11, 13], [15, 16], [18, 20], [23, 26], [31, 34]],
];
export const dish = n => n >= DISH, menu = day => DISH + day, dayOf = n => n - DISH;
export const endless = n => n > 1000 && !dish(n);
/** Beide gehören zu keiner Geschichte: kein Vorrat, keine Siegesserie, keine Sterne auf der Karte */
export const apart = n => n > 1000;
export const chapter = n => dish(n) ? dayOf(n) % MASH : endless(n) ? Math.floor(n / 1000) - 1 : Math.min(MASH, Math.floor((n - 1) / SIZE));
export const first = c => c * SIZE + 1;
/** Welches Level das im Kapitel ist. Endlos: die wievielte Runde. Tag 0 war ein Donnerstag */
export const place = n => dish(n) ? WEEK[chapter(n)][(dayOf(n) + 3) % 7][Math.floor(dayOf(n) / 21) % 2] : endless(n) ? n % 1000 : n - chapter(n) * SIZE;
export const game = n => CHAPTERS[chapter(n)].game, playing = n => CHAPTERS[chapter(n)].play;
/** Das wievielte Level dieses Spiels das ist: Endlos geht es nach dem letzten weiter */
export const step = n => (endless(n) ? SIZE : 0) + place(n);
export const boss = n => !apart(n) && place(n) % (chapter(n) === MASH ? 4 : 12) === 0;

/** Wie weit es in Kapitel c schon ging. ways steht im Spielstand: je Kapitel die Zahl der geschafften Level */
export const done = (saved, c) => saved.ways[c] >= CHAPTERS[c].size;
export const unlocked = (saved, c) => c < MASH || [0, 1, 2].every(one => done(saved, one));
/** Das nächste offene Level in Kapitel c, und wenn es keins mehr gibt, das letzte */
export const next = (saved, c) => first(c) + Math.min(saved.ways[c], CHAPTERS[c].size - 1);
export const open = (saved, n) => dish(n) || (endless(n) ? done(saved, chapter(n)) : n > 0 && n <= LAST && unlocked(saved, chapter(n)) && place(n) <= saved.ways[chapter(n)] + 1);
/** Ist das ein Level, das noch nie geschafft wurde? */
export const fresh = (saved, n) => !apart(n) && place(n) === saved.ways[chapter(n)] + 1;
export const total = saved => saved.ways.reduce((sum, one) => sum + one, 0);
export const called = n => dish(n) ? t("Tagesgericht") : endless(n) ? t("Runde {0}", number.format(place(n))) : chapter(n) === MASH ? t("Firma {0}", number.format(place(n))) : t("Level {0}", number.format(place(n)));
/** Der Rekord im Endlosmodus. Im Püree zählt, wie oft der Betrieb schon neu gegründet wurde. */
export const record = (c, n) => c === MASH ? plural(n, "Insolvenz", "Insolvenzen") : t("Runde {0}", number.format(n));
export const heading = c => c === MASH ? t("Das große Püree") : t("Kapitel {0}", number.format(c + 1));
