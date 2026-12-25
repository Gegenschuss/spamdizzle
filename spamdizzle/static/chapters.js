// Die drei Kapitel. Jedes hat seine eigene Weltkarte, sein eigenes Spiel und seinen eigenen Fortschritt, und jedes lässt sich
// sofort anfangen. Wer eins geschafft hat, kann dessen Spiel endlos spielen. Sind alle drei geschafft, wird Püree daraus:
// drei Gänge, in denen sich die Spiele abwechseln, und am Ende jedes Gangs muss sich Dieter im Dosenwall selbst verteidigen.
//
// Gerechnet wird mit einer durchlaufenden Nummer: 1 bis 36, 37 bis 72, 73 bis 108, das Püree hat 109 bis 120. Zu sehen ist
// immer die Nummer im Kapitel. Endlos sind 1001, 1002 … im ersten, 2001 … im zweiten und so weiter.

import { number, t } from "./core.js";

export const SIZE = 36, MASH = 3, COURSE = 4;   // COURSE: so viele Level hat ein Gang im Püree
export const CHAPTERS = [
  { size: SIZE, game: "match", play: t("Dreierlei"), about: t("Drei gleiche in eine Reihe, und weg damit.") },
  { size: SIZE, game: "clicker", play: t("Klickbetrug"), about: t("Klick Spam-Firmen leer, bis sie pleite sind.") },
  { size: SIZE, game: "cannon", play: t("Klopskanone"), about: t("Ziel, schieß und räum das Brett ab.") },
  { size: 12, game: "wall", play: t("Dosenwall"), about: t("Drei Gänge, alle Spiele im Wechsel. Und am Ende musst du Dieter verteidigen.") },
];
const GAMES = CHAPTERS.map(one => one.game);
export const LAST = SIZE * 3 + 12;
export const endless = n => n > 1000;
export const chapter = n => endless(n) ? Math.floor(n / 1000) - 1 : Math.min(MASH, Math.floor((n - 1) / SIZE));
export const first = c => c * SIZE + 1;
/** Welches Level das im Kapitel ist. Endlos: die wievielte Runde */
export const place = n => endless(n) ? n % 1000 : n - chapter(n) * SIZE;
/** Welches Spiel in Level n drankommt. Im Püree wechseln sie sich ab, und endlos ist dort immer Dosenwall. */
export const game = n => chapter(n) === MASH && !endless(n) ? GAMES[(place(n) - 1) % COURSE] : CHAPTERS[chapter(n)].game;
export const playing = n => CHAPTERS.find(one => one.game === game(n)).play;
/** Das wievielte Level dieses Spiels das ist: Endlos geht es nach dem letzten weiter, im Püree gibt es drei je Spiel */
export const step = n => endless(n) ? (chapter(n) === MASH ? 3 : SIZE) + place(n) : chapter(n) === MASH ? Math.ceil(place(n) / COURSE) : place(n);
export const hard = n => chapter(n) === MASH && !endless(n);
export const boss = n => !endless(n) && place(n) % (hard(n) ? COURSE : 12) === 0;

/** Wie weit es in Kapitel c schon ging. ways steht im Spielstand: je Kapitel die Zahl der geschafften Level */
export const done = (saved, c) => saved.ways[c] >= CHAPTERS[c].size;
export const unlocked = (saved, c) => c < MASH || [0, 1, 2].every(one => done(saved, one));
/** Das nächste offene Level in Kapitel c, und wenn es keins mehr gibt, das letzte */
export const next = (saved, c) => first(c) + Math.min(saved.ways[c], CHAPTERS[c].size - 1);
export const open = (saved, n) => endless(n) ? done(saved, chapter(n)) : n > 0 && n <= LAST && unlocked(saved, chapter(n)) && place(n) <= saved.ways[chapter(n)] + 1;
/** Ist das ein Level, das noch nie geschafft wurde? */
export const fresh = (saved, n) => !endless(n) && place(n) === saved.ways[chapter(n)] + 1;
export const total = saved => saved.ways.reduce((sum, one) => sum + one, 0);
export const called = n => endless(n) ? t("Runde {0}", number.format(place(n))) : t("Level {0}", number.format(place(n)));
export const heading = c => c === MASH ? t("Das große Püree") : t("Kapitel {0}", number.format(c + 1));
/** Der Gang im Püree, in dem Level n liegt */
export const course = n => [t("Vorspeise"), t("Hauptgang"), t("Nachtisch")][Math.ceil(place(n) / COURSE) - 1];
